import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../components/MeetingDither.tsx", import.meta.url), "utf8");
const field = source.match(/const FIELD = `([\s\S]*?)`;/)?.[1];

test("meeting dither squares signed values without undefined GLSL pow", () => {
  assert.ok(field, "MeetingDither exposes its module-level GLSL field");
  assert.doesNotMatch(field, /\bpow\s*\(/, "Signed GLSL pow inputs are undefined on some GPUs");
  assert.match(field, /return value \* value;/);
  assert.equal(field.match(/exp\(-meetingSquare/g)?.length, 3);
});
