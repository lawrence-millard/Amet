import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Set BASE_URL to run these HTTP integration tests against a running app.
const skipHttp = !process.env.BASE_URL;
const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:3000";

/**
 * Helper that fetches a URL and returns text and status.
 * Follows redirects by default; pass redirect: "manual" to inspect.
 */
async function get(path, opts = {}) {
  const res = await fetch(`${BASE_URL}${path}`, { redirect: "manual", ...opts });
  const text = await res.text();
  return { status: res.status, headers: res.headers, text };
}

test("public routes return 200", { skip: skipHttp }, async (t) => {
  await t.test("GET / returns 200", async () => {
    const { status } = await get("/");
    assert.equal(status, 200);
  });

  await t.test("GET /privacy returns 200", async () => {
    const { status } = await get("/privacy");
    assert.equal(status, 200);
  });

  await t.test("GET /terms returns 200", async () => {
    const { status } = await get("/terms");
    assert.equal(status, 200);
  });

  await t.test("GET /sign-in returns 200", async () => {
    const { status } = await get("/sign-in");
    assert.equal(status, 200);
  });

  await t.test("GET /sign-up returns 200", async () => {
    const { status } = await get("/sign-up");
    assert.equal(status, 200);
  });
});

test("/app shows signed-out users a card with a sign-in CTA", { skip: skipHttp }, async () => {
  const { status, text } = await get("/app");

  assert.equal(status, 200);
  // Clerk resolves the signed-out state during hydration, so the raw HTTP
  // response contains the loading card. Check the client component's shipped
  // signed-out contract as well as the response's actual sign-in link.
  const source = readFileSync(
    new URL("../app/app/page.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(source.includes('title="Sign in to view your meetings"'));
  assert.ok(source.includes('render={<Link href="/sign-in" />}'));
  assert.ok(
    text.includes('href="/sign-in"'),
    "Expected the signed-out page to link to the custom sign-in page.",
  );
});

test("cache headers match the public and private route policy", { skip: skipHttp }, async (t) => {
  const publicPaths = [
    "/",
    "/privacy",
    "/terms",
    "/robots.txt",
    "/sitemap.xml",
    "/og-image.png",
  ];
  for (const path of publicPaths) {
    await t.test(`${path} is publicly cacheable without Clerk middleware`, async () => {
      const { status, headers } = await get(path);
      assert.equal(status, 200);
      assert.equal(
        headers.get("cache-control"),
        "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
      );
      assert.equal(headers.get("x-clerk-auth-status"), null);
    });
  }

  for (const path of ["/app", "/sign-in", "/sign-up", "/api/waitlist"]) {
    await t.test(`${path} is never cached`, async () => {
      const { headers } = await get(path);
      assert.equal(
        headers.get("cache-control"),
        "private, no-cache, no-store, max-age=0, must-revalidate",
      );
      assert.equal(headers.get("vercel-cdn-cache-control"), "no-store");
    });
  }
});
