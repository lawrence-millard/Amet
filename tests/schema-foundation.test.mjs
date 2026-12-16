import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const readJson = (path) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const readText = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

const previous = readJson("../drizzle/meta/0003_snapshot.json");
const snapshot = readJson("../drizzle/meta/0004_snapshot.json");
const migration = readText("../drizzle/0004_melodic_patch.sql");
const journal = readJson("../drizzle/meta/_journal.json");

test("schema foundation snapshot preserves every existing table and meeting column", () => {
  assert.equal(snapshot.prevId, previous.id);

  for (const [key, table] of Object.entries(previous.tables)) {
    const migrated = snapshot.tables[key];
    assert.ok(migrated, `${key} must remain in the schema`);

    if (key !== "public.meetings") {
      assert.deepEqual(migrated, table, `${key} must be unchanged`);
      continue;
    }

    for (const [name, column] of Object.entries(table.columns)) {
      assert.deepEqual(migrated.columns[name], column, `meetings.${name} must be unchanged`);
    }
    for (const [name, index] of Object.entries(table.indexes)) {
      assert.deepEqual(migrated.indexes[name], index, `meetings index ${name} must be unchanged`);
    }
    for (const [name, foreignKey] of Object.entries(table.foreignKeys)) {
      assert.deepEqual(migrated.foreignKeys[name], foreignKey, `meetings FK ${name} must be unchanged`);
    }
  }
});

test("meeting guidance columns are nullable where required and language defaults to match", () => {
  const meetings = snapshot.tables["public.meetings"];
  assert.deepEqual(meetings.columns.private_notes, {
    name: "private_notes",
    type: "text",
    primaryKey: false,
    notNull: false,
  });
  assert.equal(meetings.columns.summary_template_id.type, "uuid");
  assert.equal(meetings.columns.summary_template_id.notNull, false);
  assert.equal(meetings.columns.summary_language.type, "text");
  assert.equal(meetings.columns.summary_language.notNull, true);
  assert.equal(meetings.columns.summary_language.default, "'match'");
  assert.equal(
    meetings.foreignKeys.meetings_summary_template_id_summary_templates_id_fk.onDelete,
    "set null",
  );
});

test("summary templates persist ordered headings and case-insensitive owner-scoped names", () => {
  const templates = snapshot.tables["public.summary_templates"];
  assert.deepEqual(Object.keys(templates.columns), [
    "id",
    "user_id",
    "name",
    "headings",
    "created_at",
    "updated_at",
  ]);
  assert.equal(templates.columns.headings.type, "jsonb");
  assert.equal(templates.columns.headings.notNull, true);
  assert.equal(templates.foreignKeys.summary_templates_user_id_users_id_fk.tableTo, "users");
  assert.equal(templates.foreignKeys.summary_templates_user_id_users_id_fk.onDelete, "cascade");

  const nameIndex = templates.indexes.summary_templates_user_name_idx;
  assert.equal(nameIndex.isUnique, true);
  assert.deepEqual(
    nameIndex.columns.map((column) => column.expression),
    ["user_id", 'lower("name")'],
  );
});

test("meeting shares persist revocation state with unique hashes and cascading ownership", () => {
  const shares = snapshot.tables["public.meeting_shares"];
  assert.deepEqual(Object.keys(shares.columns), [
    "id",
    "meeting_id",
    "token_hash",
    "include_transcript",
    "created_at",
    "revoked_at",
    "expires_at",
  ]);
  assert.equal(shares.columns.include_transcript.type, "boolean");
  assert.equal(shares.columns.include_transcript.notNull, true);
  assert.equal(shares.columns.include_transcript.default, false);
  assert.equal(shares.columns.revoked_at.notNull, false);
  assert.equal(shares.columns.expires_at.notNull, false);
  assert.deepEqual(
    shares.uniqueConstraints.meeting_shares_token_hash_unique.columns,
    ["token_hash"],
  );
  assert.ok(shares.indexes.meeting_shares_meeting_id_idx);
  assert.equal(shares.foreignKeys.meeting_shares_meeting_id_meetings_id_fk.onDelete, "cascade");
});

test("generated migration is additive and connected by the current journal entry", () => {
  assert.doesNotMatch(migration, /\b(DROP|TRUNCATE|DELETE\s+FROM|RENAME)\b/i);
  assert.match(migration, /ALTER TABLE "meetings" ADD COLUMN "private_notes" text;/);
  assert.match(migration, /ALTER TABLE "meetings" ADD COLUMN "summary_language" text DEFAULT 'match' NOT NULL;/);
  assert.match(migration, /ON DELETE set null/);
  assert.match(migration, /CREATE UNIQUE INDEX "summary_templates_user_name_idx" ON "summary_templates" USING btree \("user_id",lower\("name"\)\);/);
  assert.match(migration, /CONSTRAINT "meeting_shares_token_hash_unique" UNIQUE\("token_hash"\)/);

  const entry = journal.entries.find((item) => item.tag === "0004_melodic_patch");
  assert.ok(entry);
  assert.equal(entry.idx, 4);
  assert.ok(Number.isSafeInteger(entry.when) && entry.when <= Date.now());
  assert.ok(entry.when > journal.entries[3].when);
});

test("deletion wiring purges shares and account templates in foreign-key order", () => {
  const meetingDeletion = readText("../lib/services/meeting-deletion.ts");
  const accountDeletion = readText("../lib/services/account-deletion.ts");

  const meetingShareDelete = meetingDeletion.indexOf("tx.delete(schema.meetingShares)");
  const meetingDelete = meetingDeletion.indexOf(".delete(schema.meetings)");
  assert.ok(meetingShareDelete >= 0 && meetingShareDelete < meetingDelete);
  assert.ok(meetingDeletion.indexOf("await storage().delete") < meetingShareDelete);

  const storageGuard = accountDeletion.indexOf("if (failedCount > 0)");
  const shareDelete = accountDeletion.indexOf("tx.delete(schema.meetingShares)");
  const accountMeetingDelete = accountDeletion.indexOf("tx.delete(schema.meetings)");
  const templateDelete = accountDeletion.indexOf("tx.delete(schema.summaryTemplates)");
  const userDelete = accountDeletion.indexOf("tx.delete(schema.users)");
  assert.ok(storageGuard >= 0 && storageGuard < shareDelete);
  assert.ok(shareDelete >= 0 && shareDelete < accountMeetingDelete);
  assert.ok(accountMeetingDelete < templateDelete && templateDelete < userDelete);
});
