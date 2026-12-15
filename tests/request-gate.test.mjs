import test from "node:test";
import assert from "node:assert/strict";

import { createRequestGate } from "../lib/request-gate.ts";

test("only the newest request can apply its response", () => {
  const gate = createRequestGate();
  const first = gate.begin();
  const second = gate.begin();

  assert.equal(gate.isCurrent(second), true);
  assert.equal(gate.isCurrent(first), false);
});

test("starting a new request invalidates an in-flight request after clear", () => {
  const gate = createRequestGate();
  const pending = gate.begin();
  gate.begin();

  assert.equal(gate.isCurrent(pending), false);
});
