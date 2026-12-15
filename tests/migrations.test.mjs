import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const journal = JSON.parse(
  readFileSync(new URL("../drizzle/meta/_journal.json", import.meta.url), "utf8"),
);

test("migration journal is chronological and references existing SQL files", () => {
  assert.ok(journal.entries.length > 0, "journal must contain migrations");

  let previous = null;
  for (const [index, entry] of journal.entries.entries()) {
    assert.equal(entry.idx, index, `${entry.tag}: idx must match journal position`);
    assert.ok(
      existsSync(new URL(`../drizzle/${entry.tag}.sql`, import.meta.url)),
      `${entry.tag}: SQL file must exist`,
    );
    assert.ok(
      Number.isSafeInteger(entry.when) && entry.when <= Date.now(),
      `${entry.tag}: timestamp must not be in the future; later migrations would be skipped`,
    );
    if (previous) {
      assert.ok(
        entry.when > previous.when,
        `${entry.tag}: timestamp must be later than ${previous.tag}`,
      );
    }
    previous = entry;
  }
});
