import test from "node:test";
import assert from "node:assert/strict";

import { resolveClientKey } from "../lib/client-key.ts";

test("default (untrusted) mode ignores client-sent forwarding headers", () => {
  // A spoofed X-Forwarded-For must not change the bucket: every direct
  // client gets the same shared key in development.
  const spoofed = new Headers({
    "x-forwarded-for": "10.1.2.3, 198.51.100.7",
  });
  assert.deepEqual(
    resolveClientKey(spoofed, { trustProxyHeaders: "false", nodeEnv: "development" }),
    { mode: "shared" },
  );
  assert.deepEqual(
    resolveClientKey(new Headers(), {}),
    { mode: "shared" },
  );
});

test("unconfigured production fails closed instead of sharing or trusting", () => {
  assert.deepEqual(
    resolveClientKey(new Headers(), { nodeEnv: "production" }),
    { mode: "unconfigured" },
  );
  assert.deepEqual(
    resolveClientKey(
      new Headers({ "x-forwarded-for": "10.1.2.3" }),
      { nodeEnv: "production" },
    ),
    { mode: "unconfigured" },
  );
});

test("trusted mode derives a per-client key from the forwarding headers", () => {
  const chain = new Headers({
    "x-forwarded-for": "203.0.113.9, 10.0.0.1",
    "x-real-ip": "192.0.2.4",
  });
  assert.deepEqual(
    resolveClientKey(chain, { trustProxyHeaders: "true", nodeEnv: "production" }),
    { mode: "trusted", key: "203.0.113.9" },
  );
  const realIpOnly = new Headers({ "x-real-ip": "192.0.2.4" });
  assert.deepEqual(
    resolveClientKey(realIpOnly, { trustProxyHeaders: "true" }),
    { mode: "trusted", key: "192.0.2.4" },
  );
  assert.deepEqual(
    resolveClientKey(new Headers(), { trustProxyHeaders: "true" }),
    { mode: "trusted", key: "unknown" },
  );
});
