// ─── Per-user API rate limit tests ──────────────────────────────────────────
//
// Run: npx tsx --test tests/ratelimit.test.ts
// No database or Clerk session needed: the limiter is keyed by user id.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import {
  RATE_LIMITS,
  checkUserRateLimit,
  type RateLimitedEndpoint,
} from "../lib/api-rate-limit.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

let counter = 0;
function freshUser() {
  counter += 1;
  return `user_${process.pid}_${Date.now()}_${counter}`;
}

/** Spend the whole budget, then assert the next request is a 429. */
async function assertLimitTrips(endpoint: RateLimitedEndpoint) {
  const userId = freshUser();
  for (let i = 0; i < RATE_LIMITS[endpoint].limit; i++) {
    assert.equal(checkUserRateLimit(userId, endpoint), null, `request ${i + 1} should be allowed`);
  }

  const blocked = checkUserRateLimit(userId, endpoint);
  assert.ok(blocked, "request over the limit should be refused");
  assert.equal(blocked.status, 429);

  const retryAfter = blocked.headers.get("Retry-After");
  assert.ok(retryAfter && Number(retryAfter) > 0, "Retry-After header should be a positive number of seconds");

  const body = await blocked.json();
  assert.equal(body.ok, false);
  assert.match(body.error, /too many requests/i);
  assert.match(body.error, new RegExp(String(RATE_LIMITS[endpoint].limit)));
}

test("ask: 20 requests a minute per user", async () => {
  await assertLimitTrips("ask");
});

test("export: 10 requests a minute per user", async () => {
  await assertLimitTrips("export");
});

test("search: 60 requests a minute per user", async () => {
  await assertLimitTrips("search");
});

test("summary: 10 requests a minute per user", async () => {
  await assertLimitTrips("summary");
});

test("upload: 10 requests a minute per user", async () => {
  await assertLimitTrips("upload");
});

test("a second user is unaffected when one user trips the limit", async () => {
  const first = freshUser();
  const second = freshUser();

  for (let i = 0; i < RATE_LIMITS.ask.limit; i++) {
    checkUserRateLimit(first, "ask");
  }
  assert.ok(checkUserRateLimit(first, "ask"), "first user should be blocked");

  for (let i = 0; i < RATE_LIMITS.ask.limit; i++) {
    assert.equal(checkUserRateLimit(second, "ask"), null, "second user stays within budget");
  }
});

test("limits are enforced per endpoint, not per user across endpoints", async () => {
  const userId = freshUser();
  for (let i = 0; i < RATE_LIMITS.export.limit; i++) {
    checkUserRateLimit(userId, "export");
  }
  assert.ok(checkUserRateLimit(userId, "export"));
  assert.equal(checkUserRateLimit(userId, "search"), null, "search budget is separate from export");
});

test("each protected route calls the limiter for its own endpoint", () => {
  const routes = [
    { file: "app/api/meetings/[id]/ask/route.ts", endpoint: "ask" },
    { file: "app/api/meetings/[id]/export/route.ts", endpoint: "export" },
    { file: "app/api/search/route.ts", endpoint: "search" },
    { file: "app/api/meetings/[id]/summary/route.ts", endpoint: "summary" },
    { file: "app/api/meetings/route.ts", endpoint: "upload" },
  ];

  for (const { file, endpoint } of routes) {
    const source = readFileSync(join(root, file), "utf8");
    assert.match(
      source,
      new RegExp(`checkUserRateLimit\\(dbId, "${endpoint}"\\)`),
      `${file} should rate limit with the "${endpoint}" bucket`,
    );
    assert.match(
      source,
      /if \(limited\) return limited;/,
      `${file} should return the 429 response`,
    );
  }
});

test("the waitlist route keeps its own client-key limiter", () => {
  const source = readFileSync(join(root, "app/api/waitlist/route.ts"), "utf8");
  assert.match(source, /resolveClientKey/);
  assert.doesNotMatch(source, /checkUserRateLimit/, "waitlist behaviour is unchanged");
});
