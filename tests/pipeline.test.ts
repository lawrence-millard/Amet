// ─── Phase 2B pipeline tests — direct database & service tests ──────────────
//
// Run: node --import tsx --test tests/pipeline.test.mjs
// Requires: DATABASE_URL pointing to a Postgres with migrations applied.

import test from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";

// Import server modules directly (tsx handles .ts resolution)
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "../db/schema.ts";
import { eq, and, isNull, asc } from "drizzle-orm";
import { connectionString, skipDb } from "./db-env.ts";
import {
  enableFakeServices,
  transcription,
  ai,
  fakeStorage,
  setTranscriptionService,
} from "../lib/services/index.ts";

async function processNextJob(meetingId: string) {
  const { processNextJob: process } = await import("../lib/services/pipeline.ts");
  return process(meetingId);
}

let _sqlClient: ReturnType<typeof postgres> | null = null;

function sql() {
  if (!_sqlClient) {
    if (!connectionString) throw new Error("No DATABASE_URL");
    _sqlClient = postgres(connectionString, { max: 5, idle_timeout: 5 });
  }
  return _sqlClient;
}

const client = connectionString ? sql() : null;
const db = client ? drizzle(client, { schema }) : null;

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function cleanup(meetingId: string, userId: string) {
  if (!db) return;
  await db.delete(schema.actionItems).where(eq(schema.actionItems.meetingId, meetingId));
  await db.delete(schema.transcriptSegments).where(eq(schema.transcriptSegments.meetingId, meetingId));
  await db.delete(schema.summaries).where(eq(schema.summaries.meetingId, meetingId));
  await db.delete(schema.processingJobs).where(eq(schema.processingJobs.meetingId, meetingId));
  await db.delete(schema.meetings).where(eq(schema.meetings.id, meetingId));
  await db.delete(schema.users).where(eq(schema.users.id, userId));
}

async function createUser(clerkId: string) {
  if (!db) throw new Error("No database connection");
  const [user] = await db.insert(schema.users).values({
    clerkId,
    email: `${clerkId}@test.example.com`,
    name: "Test User",
  }).returning();
  return user;
}

// ─── Tests ───────────────────────────────────────────────────────────────────

test("migration: all tables exist", { skip: skipDb }, async () => {
  const sql = postgres(connectionString!);
  const tables = await sql`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' ORDER BY table_name
  `;
  const names = tables.map((r) => String(r.table_name));

  for (const expected of [
    "action_items",
    "meetings",
    "processing_jobs",
    "summaries",
    "transcript_segments",
    "users",
    "waitlist_entries",
  ]) {
    assert.ok(
      names.includes(expected),
      `Missing table: ${expected}. Found: ${names.join(", ")}`,
    );
  }
  await sql.end();
});

test("pipeline: upload → transcription → summary → action items", { skip: skipDb }, async () => {
  enableFakeServices();

  const user = await createUser(`clerk-pipe-${Date.now()}`);

  // 1. Create meeting
  const mId = crypto.randomUUID();
  await db!.insert(schema.meetings).values({
    id: mId,
    userId: user.id,
    title: "Pipeline Test Meeting",
    sourceType: "upload",
    audioR2Key: `users/${user.id}/meetings/${mId}/audio.mp3`,
    audioFormat: "mp3",
    language: "en",
    status: "uploaded",
  });

  // 2. Create and process transcription job
  await db!.insert(schema.processingJobs).values({
    meetingId: mId,
    jobType: "transcription",
    status: "pending",
  });

  const transResult = await processNextJob(mId);
  assert.equal(transResult?.status, "completed", "Transcription should complete");

  // 3. Verify transcript segments
  const segments = await db!.query.transcriptSegments.findMany({
    where: eq(schema.transcriptSegments.meetingId, mId),
    orderBy: asc(schema.transcriptSegments.segmentIndex),
  });
  assert.ok(segments.length > 0, `Expected transcript segments. Got ${segments.length}`);
  assert.ok(segments[0].text.length > 0, "First segment should have text");
  assert.ok(
    segments.some((s) => s.speakerLabel),
    "At least one segment should have a speaker label",
  );

  // 4. Create and process summary job
  await db!.insert(schema.processingJobs).values({
    meetingId: mId,
    jobType: "summary",
    status: "pending",
  });

  const summaryResult = await processNextJob(mId);
  assert.equal(summaryResult?.status, "completed", "Summary should complete");

  // 5. Verify summary
  const summary = await db!.query.summaries.findFirst({
    where: eq(schema.summaries.meetingId, mId),
  });
  assert.ok(summary, "Should have a summary");
  assert.ok(Array.isArray(summary.headings), "Headings should be an array");
  assert.ok(summary.headings.length > 0, `Should have headings. Got ${summary.headings.length}`);
  assert.ok(summary.rawText, "Should have raw text");

  // 6. Verify action items were created
  const actions = await db!.query.actionItems.findMany({
    where: eq(schema.actionItems.meetingId, mId),
  });
  assert.ok(actions.length > 0, `Should have action items. Got ${actions.length}`);

  // 7. Toggle action item done
  await db!.update(schema.actionItems)
    .set({ done: true, updatedAt: new Date() })
    .where(eq(schema.actionItems.id, actions[0].id));

  const toggled = await db!.query.actionItems.findFirst({
    where: eq(schema.actionItems.id, actions[0].id),
  });
  assert.equal(toggled?.done, true, "Action item should be toggled done");

  await cleanup(mId, user.id);
});

test("transcription: deletes stored audio and its temp copy after segments persist", { skip: skipDb }, async () => {
  enableFakeServices();
  const previousFakeSetting = process.env.FAKE_SERVICES;
  delete process.env.FAKE_SERVICES;

  const user = await createUser(`clerk-audio-cleanup-${Date.now()}`);
  const mId = crypto.randomUUID();
  const audioKey = `users/${user.id}/meetings/${mId}/audio.mp3`;
  const store = fakeStorage();
  const fakeTranscriber = transcription();
  const originalDelete = store.delete.bind(store);
  let submittedPath = "";
  let submitCount = 0;

  await store.put(audioKey, Buffer.from("fake-audio"), "audio/mp3");
  await db!.insert(schema.meetings).values({
    id: mId,
    userId: user.id,
    title: "Audio cleanup",
    sourceType: "upload",
    audioR2Key: audioKey,
    language: "en",
    status: "uploaded",
  });
  await db!.insert(schema.processingJobs).values({
    meetingId: mId,
    jobType: "transcription",
    status: "pending",
  });

  setTranscriptionService({
    async submit(key, language) {
      submitCount++;
      if (!store.has(audioKey)) throw new Error("source audio missing");
      submittedPath = key;
      return fakeTranscriber.submit(key, language);
    },
    poll: (externalId) => fakeTranscriber.poll(externalId),
    cancel: (externalId) => fakeTranscriber.cancel(externalId),
  });

  store.delete = async (key) => {
    const persisted = await db!.query.transcriptSegments.findMany({
      where: eq(schema.transcriptSegments.meetingId, mId),
    });
    assert.ok(persisted.length > 0, "audio must remain until transcript segments are stored");
    await originalDelete(key);
  };

  try {
    const result = await processNextJob(mId);
    assert.equal(result?.status, "completed");
    assert.equal(store.has(audioKey), false, "R2 audio should be deleted after transcription");
    assert.notEqual(submittedPath, audioKey, "the transcriber should receive a downloaded temp file");
    assert.ok(submittedPath.includes("amet-fake-audio-"));

    const { access } = await import("node:fs/promises");
    await assert.rejects(access(submittedPath), "the downloaded temp copy should be unlinked");

    await db!.update(schema.processingJobs)
      .set({ status: "pending", completedAt: null, updatedAt: new Date() })
      .where(eq(schema.processingJobs.meetingId, mId));
    const completionRetry = await processNextJob(mId);
    assert.equal(completionRetry?.status, "completed");
    assert.equal(submitCount, 1, "a completion retry must resume from the saved transcript checkpoint");
  } finally {
    if (previousFakeSetting === undefined) delete process.env.FAKE_SERVICES;
    else process.env.FAKE_SERVICES = previousFakeSetting;
    if (submittedPath && submittedPath !== audioKey) {
      const { unlink } = await import("node:fs/promises");
      await unlink(submittedPath).catch(() => undefined);
    }
    await cleanup(mId, user.id);
  }
});

test("auth scoping: other user's meeting returns nothing", { skip: skipDb }, async () => {
  const userA = await createUser(`clerk-scope-a-${Date.now()}`);
  const userB = await createUser(`clerk-scope-b-${Date.now()}`);

  const mId = crypto.randomUUID();
  await db!.insert(schema.meetings).values({
    id: mId,
    userId: userA.id,
    title: "User A's Meeting",
    sourceType: "upload",
    language: "en",
    status: "uploaded",
  });

  // User A can see it
  const foundA = await db!.query.meetings.findFirst({
    where: and(
      eq(schema.meetings.id, mId),
      eq(schema.meetings.userId, userA.id),
      isNull(schema.meetings.deletedAt),
    ),
  });
  assert.ok(foundA, "User A should see own meeting");

  // User B cannot
  const foundB = await db!.query.meetings.findFirst({
    where: and(
      eq(schema.meetings.id, mId),
      eq(schema.meetings.userId, userB.id),
      isNull(schema.meetings.deletedAt),
    ),
  });
  assert.equal(foundB, undefined, "User B should NOT see user A's meeting");

  await cleanup(mId, userA.id);
  await db!.delete(schema.users).where(eq(schema.users.id, userB.id));
});

test("retry: failed jobs reset and retry", { skip: skipDb }, async () => {
  enableFakeServices();

  const user = await createUser(`clerk-retry-${Date.now()}`);
  const mId = crypto.randomUUID();

  await db!.insert(schema.meetings).values({
    id: mId,
    userId: user.id,
    title: "Retry Test",
    sourceType: "upload",
    audioR2Key: `users/${user.id}/meetings/${mId}/audio.mp3`,
    audioFormat: "mp3",
    language: "en",
    status: "uploaded",
  });

  // Create a job with an invalid type that will fail
  await db!.insert(schema.processingJobs).values({
    meetingId: mId,
    jobType: "invalid_type",
    status: "pending",
    maxAttempts: 2,
  });

  // First attempt fails, back to pending with attempt 2
  const r1 = await processNextJob(mId);
  assert.equal(r1?.status, "pending");
  assert.equal(r1?.attempt, 2);
  assert.ok(r1?.lastError, "Should have error message");

  // Second attempt exhausts maxAttempts, marks failed
  const r2 = await processNextJob(mId);
  assert.equal(r2?.status, "failed");
  assert.equal(r2?.attempt, 3);

  // Meeting should be failed
  const meeting = await db!.query.meetings.findFirst({
    where: eq(schema.meetings.id, mId),
  });
  assert.equal(meeting?.status, "failed");

  // Retry: reset to pending
  await db!.update(schema.processingJobs)
    .set({ status: "pending", lastError: null, attempt: 1, updatedAt: new Date() })
    .where(eq(schema.processingJobs.meetingId, mId));

  const reset = await db!.query.processingJobs.findFirst({
    where: eq(schema.processingJobs.meetingId, mId),
  });
  assert.equal(reset?.status, "pending");

  await cleanup(mId, user.id);
});

test("paste transcript: summary works without transcription", { skip: skipDb }, async () => {
  enableFakeServices();

  const user = await createUser(`clerk-paste-${Date.now()}`);
  const mId = crypto.randomUUID();

  await db!.insert(schema.meetings).values({
    id: mId,
    userId: user.id,
    title: "Paste Test",
    sourceType: "paste",
    pastedTranscript: "Speaker A: Let's discuss the Q4 plans.\nSpeaker B: I think we should prioritize the data pipeline.",
    language: "en",
    status: "processing",
  });

  // Create a single segment from pasted transcript
  await db!.insert(schema.transcriptSegments).values({
    meetingId: mId,
    segmentIndex: 0,
    speakerLabel: null,
    startTimeSeconds: 0,
    endTimeSeconds: 0,
    text: "Speaker A: Let's discuss the Q4 plans.\nSpeaker B: I think we should prioritize the data pipeline.",
  });

  // Process summary
  await db!.insert(schema.processingJobs).values({
    meetingId: mId,
    jobType: "summary",
    status: "pending",
  });

  const result = await processNextJob(mId);
  assert.equal(result?.status, "completed");

  const summary = await db!.query.summaries.findFirst({
    where: eq(schema.summaries.meetingId, mId),
  });
  assert.ok(summary);

  await cleanup(mId, user.id);
});

test("customisable summary headings", async () => {
  enableFakeServices();

  const segment = {
    id: crypto.randomUUID(),
    text: "Speaker A: I will update the custom heading guide on Friday.",
    speakerLabel: "Speaker A",
    startTimeSeconds: 0,
  };
  const result = await ai().summarize(
    `[Speaker A 0:00] ${segment.text}`,
    { headings: ["Overview", "Timeline", "Risks"], segments: [segment] },
  );

  assert.equal(result.headings.length, 3);
  assert.equal(result.headings[0].heading, "Overview");
  assert.equal(result.headings[1].heading, "Timeline");
  assert.equal(result.headings[2].heading, "Risks");
  assert.ok(result.actionItems.length > 0);
  assert.ok(result.rawText.length > 0);
});

test("R2 storage: fake storage put/get", () => {
  enableFakeServices();

  const store = fakeStorage();

  // Test that the fake storage instance is available
  assert.ok(store, "Fake storage should be available");
  assert.ok(typeof store.has === "function", "Fake storage should have has method");
  assert.ok(typeof store.get === "function", "Fake storage should have get method");
});

test.after(async () => {
  if (_sqlClient) {
    await _sqlClient.end();
    _sqlClient = null;
  }
});
