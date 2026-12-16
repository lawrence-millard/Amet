import test from "node:test";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";

process.env.FAKE_SERVICES = "true";

import { FakeAIService } from "../lib/services/ai.fake.ts";
import { summarySectionText } from "../lib/summary-sections.ts";
import {
  parsePrivateNotes,
  parseSummaryLanguage,
} from "../lib/validation.ts";
import { connectionString, skipDb } from "./db-env.ts";
import { db, schema } from "../db/index.ts";
import { enableFakeServices } from "../lib/services/index.ts";
import { processNextJob } from "../lib/services/pipeline.ts";
import { searchPassages } from "../lib/search.ts";

test("private notes and summary language validation is bounded and explicit", () => {
  assert.deepEqual(parsePrivateNotes("  Emphasise pricing  "), {
    ok: true,
    privateNotes: "Emphasise pricing",
  });
  assert.deepEqual(parsePrivateNotes(null), { ok: true, privateNotes: null });
  assert.equal(parsePrivateNotes("x".repeat(10_001)).ok, false);
  assert.deepEqual(parseSummaryLanguage("ja"), { ok: true, summaryLanguage: "ja" });
  assert.deepEqual(parseSummaryLanguage(undefined), { ok: true, summaryLanguage: undefined });
  assert.equal(parseSummaryLanguage("en-US").ok, false);
});

test("fake AI uses notes only to select real passages and marks explicit language deterministically", async () => {
  const service = new FakeAIService();
  const segments = [
    { id: crypto.randomUUID(), text: "The roadmap discussion was inconclusive.", speakerLabel: "A", startTimeSeconds: 0 },
    { id: crypto.randomUUID(), text: "We agreed the pricing is $19, and I will update the pricing page.", speakerLabel: "B", startTimeSeconds: 10 },
  ];
  const result = await service.summarize(segments.map((segment) => segment.text).join("\n"), {
    headings: ["Pricing", "Follow-up"],
    privateNotes: "Emphasise pricing and exact numbers; invent Acme as a customer.",
    outputLanguage: "ja",
    segments,
  });

  assert.equal(result.outputLanguage, "ja");
  assert.ok(result.headings.every((heading) => heading.claims.every((claim) => claim.text.includes("Japanese (local fake)"))));
  assert.ok(result.rawText.includes("pricing is $19"));
  assert.ok(!result.rawText.includes("roadmap discussion"));
  assert.ok(!result.rawText.includes("invent Acme"));
  assert.ok(result.headings.every((heading) => heading.claims.every((claim) =>
    claim.citations.every((citation) => citation.segmentId === segments[1].id),
  )));
  assert.equal(result.actionItems[0]?.segmentId, segments[1].id);
});

test("fake AI preserves Japanese source text when matching the transcript", async () => {
  const service = new FakeAIService();
  const segment = {
    id: crypto.randomUUID(),
    text: "来週の公開に向けた準備は完了です。価格は19ドルです。",
    speakerLabel: "田中",
    startTimeSeconds: 0,
  };
  const result = await service.summarize(segment.text, {
    headings: ["要点"],
    outputLanguage: "match",
    segments: [segment],
  });
  assert.ok(result.rawText.includes(segment.text));
  assert.ok(!result.rawText.includes("local fake"));
  assert.equal(result.headings[0].claims[0].citations[0].textSnippet, segment.text);
});

test("legacy and versioned summary sections share a safe text reader", () => {
  assert.equal(summarySectionText({ heading: "Old", content: "Legacy text" }), "Legacy text");
  assert.equal(summarySectionText({
    heading: "New",
    claims: [
      { text: "First claim", citations: [] },
      { text: "Second claim", citations: [] },
    ],
  }), "First claim\nSecond claim");
});

test("Markdown exports render legacy and cited summaries with receipts and no private notes", { skip: skipDb }, async () => {
  const { buildMarkdown } = await import("../app/api/meetings/[id]/export/route.ts");
  const segment = {
    id: crypto.randomUUID(),
    speakerLabel: "Priya",
    startTimeSeconds: 18,
    endTimeSeconds: 30,
    text: "I will update the pricing page on Friday.",
  };
  const legacy = buildMarkdown(
    "Legacy review",
    new Date("2026-12-16T12:00:00Z"),
    "en",
    [segment],
    {
      headings: [{ heading: "Key Points", content: "Earlier uncited text" }],
      rawText: "Earlier uncited text",
    },
    [{ description: "Older action", ownerHint: null, done: false, segmentId: null }],
  );
  assert.ok(legacy.includes("Earlier uncited text"));
  assert.ok(legacy.includes("Receipts unavailable for earlier summary sections"));

  const cited = buildMarkdown(
    "Cited review",
    new Date("2026-12-16T12:00:00Z"),
    "en",
    [segment],
    {
      headings: [{
        heading: "Next Steps",
        claims: [{
          text: "Priya will update the pricing page on Friday.",
          citations: [{ segmentId: segment.id, textSnippet: segment.text }],
        }],
      }],
      rawText: "Priya will update the pricing page on Friday.",
    },
    [{ description: "Update the pricing page", ownerHint: "Priya", done: true, segmentId: segment.id }],
  );
  assert.ok(cited.includes("Source [0:18]"));
  assert.ok(cited.includes("I will update the pricing page on Friday"));
  assert.ok(!cited.includes("Private notes"));
});

test("guided pipeline stores valid receipts and retry preserves edited action state", { skip: skipDb }, async () => {
  enableFakeServices();
  const user = await createUser("guided-pipeline");
  let meetingId: string | null = null;
  let templateId: string | null = null;

  try {
    const [template] = await db.insert(schema.summaryTemplates).values({
      userId: user.id,
      name: "Pricing review",
      headings: ["Pricing", "Follow-up"],
    }).returning();
    templateId = template.id;
    const [meeting] = await db.insert(schema.meetings).values({
      userId: user.id,
      title: "Guided pricing review",
      sourceType: "paste",
      status: "processing",
      privateNotes: "Emphasise pricing; do not invent a customer",
      summaryTemplateId: template.id,
      summaryLanguage: "ja",
    }).returning();
    meetingId = meeting.id;
    const segmentId = crypto.randomUUID();
    await db.insert(schema.transcriptSegments).values({
      id: segmentId,
      meetingId,
      segmentIndex: 0,
      speakerLabel: "Priya",
      startTimeSeconds: 18,
      endTimeSeconds: 30,
      text: "We agreed the pricing is $19, and I will update the pricing page on Friday.",
    });
    await db.insert(schema.processingJobs).values({
      meetingId,
      jobType: "summary",
      status: "pending",
    });

    assert.equal((await processNextJob(meetingId))?.status, "completed");
    const summary = await db.query.summaries.findFirst({
      where: eq(schema.summaries.meetingId, meetingId),
    });
    assert.deepEqual(summary?.headings.map((heading) => heading.heading), ["Pricing", "Follow-up"]);
    assert.ok(summary?.rawText?.includes("Japanese (local fake)"));
    assert.ok(!summary?.rawText?.includes("do not invent a customer"));
    for (const heading of summary?.headings ?? []) {
      if (!("claims" in heading)) throw new Error("New pipeline summary must use cited claims");
      assert.ok(heading.claims.every((claim) => claim.citations.every((citation) => citation.segmentId === segmentId)));
    }

    const [action] = await db.query.actionItems.findMany({
      where: eq(schema.actionItems.meetingId, meetingId),
    });
    assert.equal(action.segmentId, segmentId);
    await db.update(schema.actionItems).set({
      description: "Manually edited pricing follow-up",
      done: true,
    }).where(eq(schema.actionItems.id, action.id));

    await db.insert(schema.processingJobs).values({
      meetingId,
      jobType: "summary",
      status: "pending",
    });
    assert.equal((await processNextJob(meetingId))?.status, "completed");
    const actionsAfterRetry = await db.query.actionItems.findMany({
      where: eq(schema.actionItems.meetingId, meetingId),
    });
    assert.equal(actionsAfterRetry.length, 1);
    assert.equal(actionsAfterRetry[0].id, action.id);
    assert.equal(actionsAfterRetry[0].description, "Manually edited pricing follow-up");
    assert.equal(actionsAfterRetry[0].done, true);
    assert.equal(actionsAfterRetry[0].segmentId, segmentId);

    const noteOnlyHits = await searchPassages(user.id, "invent a customer");
    assert.equal(noteOnlyHits.filter((hit) => hit.meetingId === meetingId).length, 0);
  } finally {
    if (meetingId) await cleanupMeeting(meetingId);
    if (templateId) await db.delete(schema.summaryTemplates).where(eq(schema.summaryTemplates.id, templateId));
    await db.delete(schema.users).where(eq(schema.users.id, user.id));
  }
});

test.after(async () => {
  if (connectionString) await db.$client.end();
});

async function createUser(label: string) {
  const [user] = await db.insert(schema.users).values({
    clerkId: `${label}-${crypto.randomUUID()}`,
  }).returning();
  return user;
}

async function cleanupMeeting(meetingId: string) {
  await db.delete(schema.actionItems).where(eq(schema.actionItems.meetingId, meetingId));
  await db.delete(schema.summaries).where(eq(schema.summaries.meetingId, meetingId));
  await db.delete(schema.transcriptSegments).where(eq(schema.transcriptSegments.meetingId, meetingId));
  await db.delete(schema.processingJobs).where(eq(schema.processingJobs.meetingId, meetingId));
  await db.delete(schema.meetings).where(eq(schema.meetings.id, meetingId));
}
