// ─── Search tests — passage search across multiple meetings ─────────────────
//
// Run: DATABASE_URL=postgresql://amet:amet@127.0.0.1:5432/amet pnpm test:search
// All cases are integration tests and are skipped when DATABASE_URL is unset.

import test from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "../db/schema.ts";
import { connectionString, skipDb } from "./db-env.ts";
import { eq } from "drizzle-orm";
import { retrievePassages, searchPassages } from "../lib/search.ts";

const pg = postgres(connectionString ?? "postgresql://127.0.0.1:5432/amet", { max: 5, idle_timeout: 5 });
const db = drizzle(pg, { schema });

interface SeedSegment {
  text: string;
  speakerLabel?: string;
  startTimeSeconds: number;
}

async function cleanup(meetingIds: string[], userIds: string[]) {
  for (const meetingId of meetingIds) {
    await db.delete(schema.transcriptSegments).where(eq(schema.transcriptSegments.meetingId, meetingId));
    await db.delete(schema.summaries).where(eq(schema.summaries.meetingId, meetingId));
    await db.delete(schema.meetings).where(eq(schema.meetings.id, meetingId));
  }
  for (const userId of userIds) {
    await db.delete(schema.users).where(eq(schema.users.id, userId));
  }
}

async function createUser(clerkId: string) {
  const [user] = await db.insert(schema.users).values({
    clerkId,
    email: `${clerkId}@test.example.com`,
    name: "Test User",
  }).returning();
  return user;
}

async function createMeetingWithTranscript(
  userId: string,
  title: string,
  segments: SeedSegment[],
) {
  const mId = crypto.randomUUID();
  await db.insert(schema.meetings).values({
    id: mId,
    userId,
    title,
    sourceType: "paste",
    pastedTranscript: segments.map((s) => s.text).join("\n"),
    language: "en",
    status: "completed",
  });

  await db.insert(schema.transcriptSegments).values(
    segments.map((s, i) => ({
      meetingId: mId,
      segmentIndex: i,
      speakerLabel: s.speakerLabel ?? "Speaker 1",
      startTimeSeconds: s.startTimeSeconds,
      endTimeSeconds: s.startTimeSeconds + 5,
      text: s.text,
    })),
  );

  return mId;
}

test("retrieval contract: blank queries return no passages without a database", async () => {
  assert.deepEqual(
    await retrievePassages({ userId: crypto.randomUUID(), query: "   " }),
    [],
  );
});

test("search: finds passages across multiple meetings with segment ids and times", { skip: skipDb }, async () => {
  const user = await createUser(`clerk-search2-${Date.now()}`);
  const m1 = await createMeetingWithTranscript(user.id, "Budget Review", [
    { text: "First we walked through the onboarding checklist for the new hires.", startTimeSeconds: 12 },
    { text: "The Q3 budget was approved without changes.", startTimeSeconds: 95 },
  ]);
  const m2 = await createMeetingWithTranscript(user.id, "Hiring Sync", [
    { text: "We refined the onboarding checklist and assigned buddies.", startTimeSeconds: 200 },
    { text: "Nothing else was decided in this meeting.", startTimeSeconds: 340 },
  ]);

  const results = await searchPassages(user.id, "onboarding");

  assert.ok(results.length >= 2, `Expected hits in both meetings, got ${results.length}`);
  const meetingIds = new Set(results.map((r) => r.meetingId));
  assert.ok(meetingIds.has(m1), "Should hit the first meeting");
  assert.ok(meetingIds.has(m2), "Should hit the second meeting");

  for (const hit of results) {
    assert.ok(hit.segmentId, "Transcript hits should carry a segmentId");
    assert.ok(hit.matchTime !== null, "Transcript hits should carry a time");
    assert.ok(
      hit.snippet.toLowerCase().includes("onboarding"),
      `Snippet should contain the word, got: ${hit.snippet}`,
    );
    assert.ok(hit.meetingTitle.length > 0);
    assert.ok(hit.meetingCreatedAt);
  }

  // The matchTime must point at the segment that matched, not the first segment.
  const hiring = results.find((r) => r.meetingId === m2);
  assert.equal(hiring?.matchTime, 200);

  await cleanup([m1, m2], [user.id]);
});

test("search: quoted phrase matches exact wording only", { skip: skipDb }, async () => {
  const user = await createUser(`clerk-phrase-${Date.now()}`);
  const m = await createMeetingWithTranscript(user.id, "Phrase Test", [
    { text: "The budget was approved by finance today.", startTimeSeconds: 30 },
  ]);

  const phrase = await searchPassages(user.id, '"budget was approved"');
  assert.ok(phrase.length >= 1, "Exact phrase should match");

  const reversed = await searchPassages(user.id, '"approved was budget"');
  assert.equal(reversed.length, 0, "Words in the wrong order should not match as a phrase");

  await cleanup([m], [user.id]);
});

test("search: short queries fall back to substring matching", { skip: skipDb }, async () => {
  const user = await createUser(`clerk-short-${Date.now()}`);
  const m = await createMeetingWithTranscript(user.id, "Short Query Test", [
    { text: "Discussed the Q3 budget numbers.", startTimeSeconds: 5 },
  ]);

  const results = await searchPassages(user.id, "Q3");
  assert.ok(results.length >= 1, "Two-character query should still find matches");
  assert.equal(results[0].meetingId, m);
  assert.ok(results[0].segmentId, "Short-query hits should still carry a segmentId");

  await cleanup([m], [user.id]);
});

test("search: a single backslash is matched literally", { skip: skipDb }, async () => {
  const user = await createUser(`clerk-backslash-${Date.now()}`);
  const m = await createMeetingWithTranscript(user.id, "Windows Paths", [
    { text: String.raw`The C:\temp path is local.`, startTimeSeconds: 5 },
  ]);

  try {
    const results = await searchPassages(user.id, "\\");
    assert.equal(results.length, 1);
    assert.equal(results[0].meetingId, m);
    assert.ok(results[0].segmentId);
  } finally {
    await cleanup([m], [user.id]);
  }
});

test("search: no results and other users' meetings stay invisible", { skip: skipDb }, async () => {
  const owner = await createUser(`clerk-scope-owner-${Date.now()}`);
  const other = await createUser(`clerk-scope-other-${Date.now()}`);
  const m = await createMeetingWithTranscript(owner.id, "Secret Planning", [
    { text: "The confidential launch date is in April.", startTimeSeconds: 10 },
  ]);

  assert.deepEqual(await searchPassages(owner.id, "xylophone"), [], "Non-matching query should return no hits");

  const leaked = await searchPassages(other.id, "confidential");
  assert.equal(
    leaked.filter((r) => r.meetingId === m).length,
    0,
    "Another user's meetings must never appear in search",
  );

  await cleanup([m], [owner.id, other.id]);
});

test("search: caps passages per meeting so several meetings surface", { skip: skipDb }, async () => {
  const user = await createUser(`clerk-cap-${Date.now()}`);
  const manyHits: SeedSegment[] = [];
  for (let i = 0; i < 9; i++) {
    manyHits.push({
      text: `Update number ${i}: the rollout plan needs another review pass.`,
      startTimeSeconds: i * 30,
    });
  }
  const m = await createMeetingWithTranscript(user.id, "Chatty Meeting", manyHits);

  const results = await searchPassages(user.id, "rollout");
  const fromMeeting = results.filter((r) => r.meetingId === m);
  assert.ok(
    fromMeeting.length > 0 && fromMeeting.length <= 5,
    `Expected 1-5 passages from one meeting, got ${fromMeeting.length}`,
  );

  await cleanup([m], [user.id]);
});

test("search: summary matches are returned for meetings with no transcript hit", { skip: skipDb }, async () => {
  const user = await createUser(`clerk-summary-${Date.now()}`);
  const m = await createMeetingWithTranscript(user.id, "Summary Only Test", [
    { text: "We talked about hiring plans at a high level.", startTimeSeconds: 5 },
  ]);

  await db.insert(schema.summaries).values({
    meetingId: m,
    headings: [{ heading: "Next Steps", content: "Post the marketing job spec." }],
    rawText: "## Next Steps\nPost the marketing job spec.",
    generatedAt: new Date(),
  });

  const results = await searchPassages(user.id, "marketing job");
  assert.ok(results.length >= 1, "Summary text should be searchable");
  assert.equal(results[0].segmentId, null, "Summary hits have no segment to jump to");
  assert.equal(results[0].meetingId, m);

  await cleanup([m], [user.id]);
});

test("search: caps short-query passages per meeting so one meeting can't fill the list", { skip: skipDb }, async () => {
  const user = await createUser(`clerk-shortcap-${Date.now()}`);
  const manyHits: SeedSegment[] = [];
  for (let i = 0; i < 9; i++) {
    manyHits.push({
      text: `Note ${i}: the Q3 numbers keep moving.`,
      startTimeSeconds: i * 30,
    });
  }
  const m = await createMeetingWithTranscript(user.id, "Q3 Chatty", manyHits);

  const results = await searchPassages(user.id, "Q3");
  const fromMeeting = results.filter((r) => r.meetingId === m);
  assert.ok(
    fromMeeting.length > 0 && fromMeeting.length <= 5,
    `Expected 1-5 passages for a short query, got ${fromMeeting.length}`,
  );

  await cleanup([m], [user.id]);
});

test("search: FTS index exists on transcript_segments", { skip: skipDb }, async () => {
  const indexResult = await pg`
    SELECT indexname FROM pg_indexes
    WHERE tablename = 'transcript_segments' AND indexname LIKE '%fts%'
  `;
  assert.ok(indexResult.length > 0, "GIN FTS index should exist on transcript_segments");
});
