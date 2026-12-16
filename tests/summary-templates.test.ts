import test from "node:test";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";

import { connectionString, skipDb } from "./db-env.ts";
import { db, schema } from "../db/index.ts";
import {
  createSummaryTemplate,
  deleteOwnedSummaryTemplate,
  findOwnedSummaryTemplate,
  listSummaryTemplates,
  parseSummaryTemplateHeadings,
  parseSummaryTemplateName,
  SummaryTemplateNameConflictError,
  updateOwnedSummaryTemplate,
} from "../lib/summary-templates.ts";

test.after(async () => {
  if (connectionString) await db.$client.end();
});

test("template names are trimmed, required, and limited to 100 characters", () => {
  assert.deepEqual(parseSummaryTemplateName("  Weekly review  "), {
    ok: true,
    name: "Weekly review",
  });
  assert.deepEqual(parseSummaryTemplateName("x".repeat(100)), {
    ok: true,
    name: "x".repeat(100),
  });

  for (const value of [undefined, null, 42, "", "   "]) {
    assert.equal(parseSummaryTemplateName(value).ok, false);
  }
  assert.equal(parseSummaryTemplateName("x".repeat(101)).ok, false);
});

test("template headings are trimmed in order and enforce all heading constraints", () => {
  assert.deepEqual(parseSummaryTemplateHeadings(["  Context ", "Decisions", " Next steps "]), {
    ok: true,
    headings: ["Context", "Decisions", "Next steps"],
  });
  assert.deepEqual(parseSummaryTemplateHeadings(["One"]), {
    ok: true,
    headings: ["One"],
  });
  assert.equal(
    parseSummaryTemplateHeadings(Array.from({ length: 10 }, (_, index) => `Heading ${index + 1}`)).ok,
    true,
  );

  for (const value of [
    undefined,
    null,
    "Decisions",
    [],
    Array.from({ length: 11 }, (_, index) => `Heading ${index + 1}`),
    [""],
    ["Valid", "   "],
    [42],
    ["x".repeat(101)],
  ]) {
    assert.equal(parseSummaryTemplateHeadings(value).ok, false);
  }
});

test("malformed template or owner IDs return null without issuing a database query", async () => {
  assert.equal(await findOwnedSummaryTemplate("not-a-uuid", crypto.randomUUID()), null);
  assert.equal(await findOwnedSummaryTemplate(crypto.randomUUID(), "not-a-uuid"), null);
  assert.equal(await deleteOwnedSummaryTemplate("not-a-uuid", crypto.randomUUID()), false);
});

test("template persistence scopes reads, updates, deletes, and duplicate names to the owner", { skip: skipDb }, async () => {
  const owner = await createUser("template-owner");
  const other = await createUser("template-other");

  try {
    const created = await createSummaryTemplate(owner.id, {
      name: "Weekly Review",
      headings: ["Wins", "Decisions"],
    });
    const otherTemplate = await createSummaryTemplate(other.id, {
      name: "weekly review",
      headings: ["Other"],
    });
    assert.equal(created.name, "Weekly Review");
    assert.deepEqual(created.headings, ["Wins", "Decisions"]);
    assert.ok(created.createdAt);
    assert.ok(created.updatedAt);

    await assert.rejects(
      createSummaryTemplate(owner.id, {
        name: "WEEKLY REVIEW",
        headings: ["Duplicate"],
      }),
      SummaryTemplateNameConflictError,
    );

    assert.deepEqual(
      (await listSummaryTemplates(owner.id)).map((template) => template.id),
      [created.id],
    );
    assert.equal((await findOwnedSummaryTemplate(created.id, owner.id))?.id, created.id);
    assert.equal(await findOwnedSummaryTemplate(created.id, other.id), null);
    assert.equal(await updateOwnedSummaryTemplate(created.id, other.id, { name: "Taken" }), null);
    assert.equal(await deleteOwnedSummaryTemplate(created.id, other.id), false);
    assert.equal((await findOwnedSummaryTemplate(created.id, owner.id))?.name, "Weekly Review");
    assert.equal((await findOwnedSummaryTemplate(otherTemplate.id, other.id))?.name, "weekly review");
  } finally {
    await cleanupUser(owner.id);
    await cleanupUser(other.id);
  }
});

test("template updates preserve order and deletion resets meetings without deleting summaries", { skip: skipDb }, async () => {
  const owner = await createUser("template-lifecycle");
  let meetingId: string | null = null;

  try {
    const template = await createSummaryTemplate(owner.id, {
      name: "Review",
      headings: ["Context", "Decisions"],
    });
    await createSummaryTemplate(owner.id, {
      name: "Existing name",
      headings: ["One"],
    });
    await assert.rejects(
      updateOwnedSummaryTemplate(template.id, owner.id, { name: "EXISTING NAME" }),
      SummaryTemplateNameConflictError,
    );

    const updated = await updateOwnedSummaryTemplate(template.id, owner.id, {
      name: "Updated review",
      headings: ["Next steps", "Context", "Decisions"],
    });
    assert.equal(updated?.name, "Updated review");
    assert.deepEqual(updated?.headings, ["Next steps", "Context", "Decisions"]);

    const [meeting] = await db
      .insert(schema.meetings)
      .values({
        userId: owner.id,
        title: "Template lifecycle",
        summaryTemplateId: template.id,
      })
      .returning();
    meetingId = meeting.id;
    const originalHeadings = [{ heading: "Decisions", content: "Keep the existing summary." }];
    await db.insert(schema.summaries).values({
      meetingId: meeting.id,
      headings: originalHeadings,
      rawText: "Existing generated summary",
    });

    assert.equal(await deleteOwnedSummaryTemplate(template.id, owner.id), true);
    assert.equal(await deleteOwnedSummaryTemplate(template.id, owner.id), false);
    assert.equal(await findOwnedSummaryTemplate(template.id, owner.id), null);

    const resetMeeting = await db.query.meetings.findFirst({
      where: eq(schema.meetings.id, meeting.id),
    });
    const retainedSummary = await db.query.summaries.findFirst({
      where: eq(schema.summaries.meetingId, meeting.id),
    });
    assert.equal(resetMeeting?.summaryTemplateId, null);
    assert.deepEqual(retainedSummary?.headings, originalHeadings);
    assert.equal(retainedSummary?.rawText, "Existing generated summary");
  } finally {
    if (meetingId) {
      await db.delete(schema.summaries).where(eq(schema.summaries.meetingId, meetingId));
      await db.delete(schema.meetings).where(eq(schema.meetings.id, meetingId));
    }
    await cleanupUser(owner.id);
  }
});

async function createUser(label: string) {
  const [user] = await db
    .insert(schema.users)
    .values({ clerkId: `${label}-${crypto.randomUUID()}` })
    .returning();
  return user;
}

async function cleanupUser(userId: string) {
  const meetings = await db.query.meetings.findMany({
    where: eq(schema.meetings.userId, userId),
    columns: { id: true },
  });
  for (const meeting of meetings) {
    await db.delete(schema.summaries).where(eq(schema.summaries.meetingId, meeting.id));
    await db.delete(schema.meetings).where(eq(schema.meetings.id, meeting.id));
  }
  await db.delete(schema.summaryTemplates).where(eq(schema.summaryTemplates.userId, userId));
  await db.delete(schema.users).where(eq(schema.users.id, userId));
}
