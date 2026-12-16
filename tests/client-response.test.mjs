import test from "node:test";
import assert from "node:assert/strict";

import { readApiError } from "../lib/client-response.ts";

test("readApiError returns the server's actionable message", async () => {
  const response = Response.json({ error: "Storage rejected deletion." }, { status: 502 });
  assert.equal(await readApiError(response, "Try again."), "Storage rejected deletion.");
});

test("readApiError falls back for empty or malformed responses", async () => {
  assert.equal(await readApiError(new Response("not json", { status: 500 }), "Try again."), "Try again.");
  assert.equal(await readApiError(Response.json({ error: "  " }), "Try again."), "Try again.");
});
