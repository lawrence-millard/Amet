import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  MAX_CUSTOM_HEADING_LENGTH,
  MAX_CUSTOM_HEADINGS,
  MAX_QUESTION_LENGTH,
  parseCustomHeadings,
  parseQuestion,
} from "../lib/validation.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

test("question validation trims valid input and enforces the prompt bound", () => {
  assert.deepEqual(parseQuestion("  What was decided?  "), {
    ok: true,
    question: "What was decided?",
  });
  assert.equal(parseQuestion("x".repeat(MAX_QUESTION_LENGTH)).ok, true);

  for (const value of [undefined, null, 42, "", "   "]) {
    assert.deepEqual(parseQuestion(value), {
      ok: false,
      error: "Question is required.",
    });
  }
  assert.deepEqual(parseQuestion("x".repeat(MAX_QUESTION_LENGTH + 1)), {
    ok: false,
    error: `Question must be ${MAX_QUESTION_LENGTH} characters or fewer.`,
  });
});

test("custom heading validation trims valid headings and defaults only when omitted", () => {
  assert.deepEqual(parseCustomHeadings(undefined), {
    ok: true,
    headings: undefined,
  });
  assert.deepEqual(parseCustomHeadings([]), { ok: true, headings: [] });
  assert.deepEqual(parseCustomHeadings(["  Decisions  ", "Next Steps"]), {
    ok: true,
    headings: ["Decisions", "Next Steps"],
  });
  assert.equal(
    parseCustomHeadings(Array.from({ length: MAX_CUSTOM_HEADINGS }, () => "Heading")).ok,
    true,
  );
  assert.equal(
    parseCustomHeadings(Array.from({ length: MAX_CUSTOM_HEADINGS + 1 }, () => "Heading")).ok,
    false,
  );
  assert.equal(parseCustomHeadings("Decisions").ok, false);
  assert.equal(parseCustomHeadings(null).ok, false);
  assert.equal(parseCustomHeadings(["Decisions", 42]).ok, false);
  assert.equal(parseCustomHeadings(["   "]).ok, false);
  assert.equal(parseCustomHeadings(["x".repeat(MAX_CUSTOM_HEADING_LENGTH)]).ok, true);
  assert.equal(parseCustomHeadings(["x".repeat(MAX_CUSTOM_HEADING_LENGTH + 1)]).ok, false);
});

test("AI routes validate input before calling the model", () => {
  const cases = [
    {
      file: "app/api/meetings/[id]/ask/route.ts",
      validator: "parseQuestion(body.question)",
    },
    {
      file: "app/api/meetings/[id]/summary/route.ts",
      validator: "parseCustomHeadings(body.headings)",
    },
  ];

  for (const { file, validator } of cases) {
    const source = readFileSync(join(root, file), "utf8");
    const validationIndex = source.indexOf(validator);
    const modelIndex = source.indexOf("ai().");
    assert.ok(validationIndex >= 0, `${file} should use its input validator`);
    assert.ok(modelIndex > validationIndex, `${file} should validate before the model call`);
    assert.match(source, /if \(!parsed\w+\.ok\)/);
  }
});
