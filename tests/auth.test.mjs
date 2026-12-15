import test from "node:test";
import assert from "node:assert/strict";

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

test("/app redirects unauthenticated users to sign-in", { skip: skipHttp }, async () => {
  const { status, text } = await get("/app");

  // Clerk's auth.protect() triggers a Next.js RSC redirect. The initial response
  // is 200 with either a meta refresh tag (non-JS fallback) or an RSC redirect
  // payload that the browser's JS picks up.
  const hasRedirect =
    text.includes('http-equiv="refresh"') &&
    text.includes("/sign-in");
  const hasRscRedirect =
    text.includes("NEXT_REDIRECT") &&
    text.includes("/sign-in");

  assert.ok(
    hasRedirect || hasRscRedirect,
    `Expected a redirect to /sign-in in the response. Status: ${status}. ` +
    `Has meta refresh: ${hasRedirect}. Has RSC redirect: ${hasRscRedirect}.`,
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
