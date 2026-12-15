import test from "node:test";
import assert from "node:assert/strict";

import { trackLandingEvent } from "../lib/track-landing-event.ts";

test("a rejected analytics request is handled", async () => {
  const originalFetch = globalThis.fetch;
  const unhandled = [];
  const onUnhandled = (reason) => unhandled.push(reason);
  process.on("unhandledRejection", onUnhandled);

  try {
    globalThis.fetch = () => Promise.reject(new Error("offline"));
    trackLandingEvent("waitlist_view", "test");
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.deepEqual(unhandled, []);
  } finally {
    process.off("unhandledRejection", onUnhandled);
    globalThis.fetch = originalFetch;
  }
});
