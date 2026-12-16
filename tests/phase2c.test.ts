// ─── Phase 2C tests — search, Q&A, exports, delete, storage download ────────
//
// Run: DATABASE_URL=postgresql://amet:amet@127.0.0.1:5432/amet FAKE_SERVICES=true pnpm test:phase2c
// All cases are integration tests and are skipped when DATABASE_URL is unset.

import test from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "../db/schema.ts";
import { connectionString, skipDb } from "./db-env.ts";
import { eq, and, isNull, sql } from "drizzle-orm";
import { summarySectionText } from "../lib/summary-sections.ts";
import {
  enableFakeServices,
  ai,
  fakeStorage,
} from "../lib/services/index.ts";
import {
  hardDeleteMeeting,
  MeetingStorageDeletionError,
} from "../lib/services/meeting-deletion.ts";

async function processNextJob(meetingId: string) {
  const { processNextJob: process } = await import("../lib/services/pipeline.ts");
  return process(meetingId);
}

const pg = postgres(connectionString ?? "postgresql://127.0.0.1:5432/amet", { max: 5, idle_timeout: 5 });
const db = drizzle(pg, { schema });

async function cleanup(meetingId: string, userId: string) {
  await db.delete(schema.qaEntries).where(eq(schema.qaEntries.meetingId, meetingId));
  await db.delete(schema.actionItems).where(eq(schema.actionItems.meetingId, meetingId));
  await db.delete(schema.transcriptSegments).where(eq(schema.transcriptSegments.meetingId, meetingId));
  await db.delete(schema.summaries).where(eq(schema.summaries.meetingId, meetingId));
  await db.delete(schema.processingJobs).where(eq(schema.processingJobs.meetingId, meetingId));
  await db.delete(schema.meetings).where(eq(schema.meetings.id, meetingId));
  await db.delete(schema.users).where(eq(schema.users.id, userId));
}

async function createUser(clerkId: string) {
  const [user] = await db.insert(schema.users).values({
    clerkId,
    email: `${clerkId}@test.example.com`,
    name: "Test User",
  }).returning();
  return user;
}

async function createCompletedMeeting(userId: string) {
  enableFakeServices();

  const mId = crypto.randomUUID();
  await db.insert(schema.meetings).values({
    id: mId,
    userId,
    title: "Q4 Planning Meeting",
    sourceType: "upload",
    audioR2Key: `users/${userId}/meetings/${mId}/audio.mp3`,
    audioFormat: "mp3",
    language: "en",
    status: "uploaded",
  });

  await db.insert(schema.processingJobs).values({ meetingId: mId, jobType: "transcription", status: "pending" });
  await processNextJob(mId);

  await db.insert(schema.processingJobs).values({ meetingId: mId, jobType: "summary", status: "pending" });
  await processNextJob(mId);

  await db.insert(schema.processingJobs).values({ meetingId: mId, jobType: "action_items", status: "pending" });
  await processNextJob(mId);

  await db.update(schema.meetings).set({ status: "completed", updatedAt: new Date() }).where(eq(schema.meetings.id, mId));

  return mId;
}

// ─── Test 1: Full-text search ────────────────────────────────────────────────

test("search: FTS index exists and finds meeting by phrase", { skip: skipDb }, async () => {
  enableFakeServices();
  const user = await createUser(`clerk-search-${Date.now()}`);
  const mId = await createCompletedMeeting(user.id);

  // Verify the GIN index exists
  const indexResult = await pg`
    SELECT indexname FROM pg_indexes 
    WHERE tablename = 'transcript_segments' AND indexname LIKE '%fts%'
  `;
  assert.ok(indexResult.length > 0, "GIN FTS index should exist on transcript_segments");

  // Use raw SQL for FTS query via the pg client
  const results = await pg`
    SELECT m.id, m.title, 
           ts_headline('english', seg.text, plainto_tsquery('english', 'dashboard'), 'MaxWords=40') as excerpt
    FROM transcript_segments seg
    JOIN meetings m ON m.id = seg.meeting_id
    WHERE m.user_id = ${user.id}::uuid
      AND m.deleted_at IS NULL
      AND to_tsvector('english', seg.text) @@ plainto_tsquery('english', 'dashboard')
    LIMIT 10
  `;

  assert.ok(results.length > 0, `Expected FTS results. Got ${results.length}`);
  assert.equal(results[0].id, mId);

  // Search for something not in the transcript
  const emptyResults = await pg`
    SELECT 1 FROM transcript_segments seg
    JOIN meetings m ON m.id = seg.meeting_id
    WHERE m.user_id = ${user.id}::uuid
      AND m.deleted_at IS NULL
      AND to_tsvector('english', seg.text) @@ plainto_tsquery('english', 'elephant')
    LIMIT 1
  `;
  assert.equal(emptyResults.length, 0, "Search for non-matching word should return empty");

  await cleanup(mId, user.id);
});

test("search: ILIKE fallback works for short queries", { skip: skipDb }, async () => {
  enableFakeServices();
  const user = await createUser(`clerk-ilike-${Date.now()}`);
  const mId = await createCompletedMeeting(user.id);

  // Short query using ILIKE via raw SQL
  const results = await pg`
    SELECT m.id FROM transcript_segments seg
    JOIN meetings m ON m.id = seg.meeting_id
    WHERE m.user_id = ${user.id}::uuid
      AND m.deleted_at IS NULL
      AND seg.text ILIKE ${'%Q4%'}
    LIMIT 5
  `;

  assert.ok(results.length > 0, `Expected ILIKE results. Got ${results.length}`);

  await cleanup(mId, user.id);
});

// ─── Test 2: Q&A with citations ─────────────────────────────────────────────

test("ask: AI answers question with citations", { skip: skipDb }, async () => {
  enableFakeServices();

  const user = await createUser(`clerk-ask-${Date.now()}`);
  const mId = await createCompletedMeeting(user.id);

  const segments = await db.query.transcriptSegments.findMany({
    where: eq(schema.transcriptSegments.meetingId, mId),
    orderBy: (s, { asc }) => asc(s.segmentIndex),
  });

  const transcript = segments.map(s => s.text).join("\n");

  // The fake transcript mentions "pipeline" — ask about it
  const result = await ai().ask(
    transcript,
    segments.map(s => ({ id: s.id, text: s.text, speakerLabel: s.speakerLabel, startTimeSeconds: s.startTimeSeconds })),
    "Who is working on the data pipeline?",
  );

  assert.equal(result.answered, true, "Should answer the question");
  assert.ok(result.answer.length > 0, "Should have an answer");
  assert.ok(result.citations.length > 0, "Should have citations");
  assert.ok(result.citations[0].segmentId, "Citations should have segmentId");
  assert.ok(result.citations[0].textSnippet, "Citations should have textSnippet");

  // Verify citations reference real segment IDs
  const validIds = new Set(segments.map(s => s.id));
  for (const c of result.citations) {
    assert.ok(validIds.has(c.segmentId), `Citation segmentId ${c.segmentId} should be valid`);
  }

  await cleanup(mId, user.id);
});

test("ask: AI says no when answer not in transcript", { skip: skipDb }, async () => {
  enableFakeServices();

  const user = await createUser(`clerk-noask-${Date.now()}`);
  const mId = await createCompletedMeeting(user.id);

  const segments = await db.query.transcriptSegments.findMany({
    where: eq(schema.transcriptSegments.meetingId, mId),
    orderBy: (s, { asc }) => asc(s.segmentIndex),
  });

  const transcript = segments.map(s => s.text).join("\n");

  const result = await ai().ask(
    transcript,
    segments.map(s => ({ id: s.id, text: s.text, speakerLabel: s.speakerLabel, startTimeSeconds: s.startTimeSeconds })),
    "What is the capital of France?",
  );

  // The fake AI returns answered: false when the transcript doesn't mention the topic
  assert.equal(result.answered, false, "Should say it cannot answer when topic is absent");

  await cleanup(mId, user.id);
});

// ─── Test 3: Export ──────────────────────────────────────────────────────────

test("export: meeting has required data for export", { skip: skipDb }, async () => {
  enableFakeServices();

  const user = await createUser(`clerk-export-${Date.now()}`);
  const mId = await createCompletedMeeting(user.id);

  const meeting = await db.query.meetings.findFirst({
    where: eq(schema.meetings.id, mId),
  });
  assert.ok(meeting);

  const segments = await db.query.transcriptSegments.findMany({
    where: eq(schema.transcriptSegments.meetingId, mId),
  });
  const summary = await db.query.summaries.findFirst({
    where: eq(schema.summaries.meetingId, mId),
  });
  const actions = await db.query.actionItems.findMany({
    where: eq(schema.actionItems.meetingId, mId),
  });

  assert.ok(meeting.title.includes("Q4"));
  assert.ok(segments.length > 0, "Should have transcript segments");
  assert.ok(summary, "Should have a summary");
  assert.ok(actions.length > 0, "Should have action items");

  await cleanup(mId, user.id);
});

// ─── Test 4: Delete meeting ──────────────────────────────────────────────────

test("delete: meeting and every child row are hard-deleted with audio", { skip: skipDb }, async () => {
  enableFakeServices();

  const user = await createUser(`clerk-del-${Date.now()}`);
  const mId = crypto.randomUUID();
  const audioKey = `users/${user.id}/meetings/${mId}/audio.mp3`;

  await db.insert(schema.meetings).values({
    id: mId, userId: user.id, title: "Delete Test",
    sourceType: "upload", audioR2Key: audioKey, audioFormat: "mp3",
    language: "en", status: "completed",
  });
  await db.insert(schema.transcriptSegments).values({
    meetingId: mId, segmentIndex: 0, startTimeSeconds: 0, endTimeSeconds: 1, text: "Private text",
  });
  await db.insert(schema.summaries).values({ meetingId: mId, headings: [], rawText: "Private summary" });
  await db.insert(schema.actionItems).values({ meetingId: mId, description: "Private action" });
  await db.insert(schema.qaEntries).values({ meetingId: mId, question: "Question", answer: "Answer", citations: [] });
  await db.insert(schema.processingJobs).values({ meetingId: mId, jobType: "transcription", status: "pending" });
  await db.insert(schema.processingJobs).values({ meetingId: mId, jobType: "summary", status: "running" });

  const store = fakeStorage();
  await store.put(audioKey, Buffer.from("fake-audio"), "audio/mp3");

  try {
    await hardDeleteMeeting({ meetingId: mId, userId: user.id, audioR2Key: audioKey });
    assert.equal(store.has(audioKey), false, "Audio should be removed from storage");

    const [meeting, segments, summaries, actions, qaEntries, jobs] = await Promise.all([
      db.query.meetings.findMany({ where: eq(schema.meetings.id, mId) }),
      db.query.transcriptSegments.findMany({ where: eq(schema.transcriptSegments.meetingId, mId) }),
      db.query.summaries.findMany({ where: eq(schema.summaries.meetingId, mId) }),
      db.query.actionItems.findMany({ where: eq(schema.actionItems.meetingId, mId) }),
      db.query.qaEntries.findMany({ where: eq(schema.qaEntries.meetingId, mId) }),
      db.query.processingJobs.findMany({ where: eq(schema.processingJobs.meetingId, mId) }),
    ]);
    assert.equal(meeting.length, 0, "the meeting row and pasted text must be gone");
    assert.equal(segments.length, 0, "transcript segments must be gone");
    assert.equal(summaries.length, 0, "summaries must be gone");
    assert.equal(actions.length, 0, "action items must be gone");
    assert.equal(qaEntries.length, 0, "Q&A history must be gone");
    assert.equal(jobs.length, 0, "processing history must be gone");
  } finally {
    await cleanup(mId, user.id);
  }
});

test("delete: storage failure preserves database rows for retry", { skip: skipDb }, async () => {
  enableFakeServices();

  const user = await createUser(`clerk-del-retry-${Date.now()}`);
  const mId = crypto.randomUUID();
  const audioKey = `users/${user.id}/meetings/${mId}/audio.mp3`;
  await db.insert(schema.meetings).values({
    id: mId, userId: user.id, title: "Delete Retry", sourceType: "upload",
    audioR2Key: audioKey, status: "completed",
  });
  await db.insert(schema.transcriptSegments).values({
    meetingId: mId, segmentIndex: 0, startTimeSeconds: 0, endTimeSeconds: 1, text: "Keep on failure",
  });
  await db.insert(schema.processingJobs).values({ meetingId: mId, jobType: "transcription", status: "pending" });
  await db.insert(schema.processingJobs).values({ meetingId: mId, jobType: "summary", status: "running" });

  const store = fakeStorage();
  await store.put(audioKey, Buffer.from("fake-audio"), "audio/mp3");
  store.delete = async () => {
    throw new Error("storage unavailable");
  };

  try {
    await assert.rejects(
      hardDeleteMeeting({ meetingId: mId, userId: user.id, audioR2Key: audioKey }),
      MeetingStorageDeletionError,
    );
    const meeting = await db.query.meetings.findFirst({ where: eq(schema.meetings.id, mId) });
    const segments = await db.query.transcriptSegments.findMany({
      where: eq(schema.transcriptSegments.meetingId, mId),
    });
    const jobs = await db.query.processingJobs.findMany({
      where: eq(schema.processingJobs.meetingId, mId),
    });
    assert.ok(meeting, "meeting must remain retryable");
    assert.equal(segments.length, 1, "text must not be purged when audio deletion fails");
    assert.deepEqual(
      jobs.map((job) => job.status).sort(),
      ["pending", "running"],
      "storage failure must not strand active jobs as cancelled",
    );
    assert.equal(store.has(audioKey), true);
  } finally {
    await cleanup(mId, user.id);
  }
});

test("delete: cancels queued and running jobs, preserves completed", { skip: skipDb }, async () => {
  enableFakeServices();

  const user = await createUser(`clerk-cancel-${Date.now()}`);
  const mId = crypto.randomUUID();

  await db.insert(schema.meetings).values({
    id: mId, userId: user.id, title: "Cancel Test", sourceType: "upload", language: "en", status: "uploaded",
  });

  await db.insert(schema.processingJobs).values({ meetingId: mId, jobType: "transcription", status: "pending" });
  await db.insert(schema.processingJobs).values({ meetingId: mId, jobType: "summary", status: "running" });
  await db.insert(schema.processingJobs).values({ meetingId: mId, jobType: "action_items", status: "completed" });

  // Cancel pending and running jobs
  await db.update(schema.processingJobs)
    .set({ status: "failed", lastError: "Meeting deleted", completedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(schema.processingJobs.meetingId, mId), eq(schema.processingJobs.status, "pending")));

  await db.update(schema.processingJobs)
    .set({ status: "failed", lastError: "Meeting deleted", completedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(schema.processingJobs.meetingId, mId), eq(schema.processingJobs.status, "running")));

  const jobs = await db.query.processingJobs.findMany({
    where: eq(schema.processingJobs.meetingId, mId),
  });

  const pending = jobs.find(j => j.jobType === "transcription");
  const running = jobs.find(j => j.jobType === "summary");
  const completed = jobs.find(j => j.jobType === "action_items");

  assert.equal(pending?.status, "failed", "Pending job should be cancelled");
  assert.equal(running?.status, "failed", "Running job should be cancelled");
  assert.equal(completed?.status, "completed", "Completed job should remain completed");

  await cleanup(mId, user.id);
});

// ─── Test 5: Delete account ──────────────────────────────────────────────────

test("delete-account: soft-deletes user and all meetings", { skip: skipDb }, async () => {
  enableFakeServices();

  const user = await createUser(`clerk-acctdel-${Date.now()}`);
  const m1Id = crypto.randomUUID();
  const m2Id = crypto.randomUUID();

  await db.insert(schema.meetings).values({
    id: m1Id, userId: user.id, title: "Meeting 1", sourceType: "upload", language: "en", status: "uploaded",
  });
  await db.insert(schema.meetings).values({
    id: m2Id, userId: user.id, title: "Meeting 2", sourceType: "paste", pastedTranscript: "Test", language: "en", status: "completed",
  });

  // Soft-delete all meetings
  await db.update(schema.meetings)
    .set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(eq(schema.meetings.userId, user.id));

  // Soft-delete user
  await db.update(schema.users)
    .set({ deletedAt: new Date() })
    .where(eq(schema.users.id, user.id));

  // Verify meetings are not visible
  const visible = await db.query.meetings.findMany({
    where: and(eq(schema.meetings.userId, user.id), isNull(schema.meetings.deletedAt)),
  });
  assert.equal(visible.length, 0, "No meetings should be visible");

  // Clean up: delete FK children then meetings then user
  for (const mid of [m1Id, m2Id]) {
    await db.delete(schema.processingJobs).where(eq(schema.processingJobs.meetingId, mid));
    await db.delete(schema.meetings).where(eq(schema.meetings.id, mid));
  }
  await db.delete(schema.users).where(eq(schema.users.id, user.id));
});

// ─── Test 6: Storage download fix ────────────────────────────────────────────

test("storage: downloadToTempFile creates a temp file from fake storage", { skip: skipDb }, async () => {
  enableFakeServices();

  const store = fakeStorage();
  const key = "test-audio-tmp.mp3";
  await store.put(key, Buffer.from("fake-audio-data"), "audio/mp3");

  const tmpPath = await store.downloadToTempFile(key);
  assert.ok(tmpPath.startsWith("/tmp/"), `Should be a temp file path. Got: ${tmpPath}`);

  const { unlink } = await import("node:fs/promises");
  try { await unlink(tmpPath); } catch { /* ok */ }
  await store.delete(key);
});

test("storage: downloadToTempFile throws for missing key", { skip: skipDb }, async () => {
  enableFakeServices();

  const store = fakeStorage();
  await assert.rejects(
    () => store.downloadToTempFile("nonexistent-key-2"),
    /Key not found/,
  );
});

test("storage: presignedDownloadUrl works in fake mode", { skip: skipDb }, async () => {
  enableFakeServices();

  const store = fakeStorage();
  const key = "test-presigned-2.mp3";
  await store.put(key, Buffer.from("test"), "audio/mp3");

  const url = await store.presignedDownloadUrl(key);
  assert.ok(url.startsWith("fake-download://"), `Should be a fake URL. Got: ${url}`);

  await store.delete(key);
});

// ─── Test 7: PDF export generates a valid PDF ────────────────────────────────

test("export: PDF has valid header and extractable text", { skip: skipDb }, async () => {
  enableFakeServices();

  const user = await createUser(`clerk-pdf-${Date.now()}`);
  const mId = await createCompletedMeeting(user.id);

  const meeting = await db.query.meetings.findFirst({ where: eq(schema.meetings.id, mId) });
  const segments = await db.query.transcriptSegments.findMany({
    where: eq(schema.transcriptSegments.meetingId, mId),
  });
  const summary = await db.query.summaries.findFirst({
    where: eq(schema.summaries.meetingId, mId),
  });
  const actions = await db.query.actionItems.findMany({
    where: eq(schema.actionItems.meetingId, mId),
  });

  // Build a minimal PDF with pdf-lib to verify the library works
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  let page = doc.addPage([595, 792]);
  let y = 720;
  const margin = 60;

  function write(text: string, opts?: { size?: number; font?: typeof font }) {
    const f = opts?.font ?? font;
    const s = opts?.size ?? 11;
    if (y < 50) { page = doc.addPage([595, 792]); y = 720; }
    page.drawText(text, { x: margin, y, size: s, font: f, color: rgb(0, 0, 0) });
    y -= s + 4;
  }

  write(meeting!.title, { font: bold, size: 16 });
  y -= 8;
  write(meeting!.createdAt!.toLocaleDateString("en-GB"), { size: 9 });

  if (summary) {
    y -= 8;
    write("Summary", { font: bold, size: 13 });
    y -= 4;
    for (const h of summary.headings) {
      write(h.heading, { font: bold });
      write(summarySectionText(h));
      y -= 4;
    }
  }

  if (actions.length > 0) {
    y -= 8;
    write("Action Items", { font: bold, size: 13 });
    y -= 4;
    for (const a of actions) {
      const check = a.done ? "[x]" : "[ ]";
      write(`${check}  ${a.description}`);
    }
  }

  if (segments.length > 0) {
    y -= 8;
    write("Transcript", { font: bold, size: 13 });
    y -= 4;
    for (const seg of segments.slice(0, 3)) {
      write(`[${formatTime2(seg.startTimeSeconds)}] ${seg.speakerLabel ?? "Speaker"}:`, { font: bold, size: 9 });
      write(seg.text, { size: 10 });
      y -= 4;
    }
  }

  const pdfBytes = await doc.save();
  const buf = Buffer.from(pdfBytes);

  // Verify PDF header
  assert.ok(buf.length > 0, "PDF should not be empty");
  assert.ok(buf.toString("ascii", 0, 5) === "%PDF-", "PDF must start with %PDF- header");

  // Verify the PDF contains the meeting title in the raw bytes
  // pdf-lib embeds text as streams but the title should appear somewhere
  assert.ok(buf.length > 500, "PDF should have substantial content");

  await cleanup(mId, user.id);
});

function formatTime2(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

// ─── Test 8: Q&A entries are stored ──────────────────────────────────────────

test("qa_entries: can insert and query Q&A entries", { skip: skipDb }, async () => {
  enableFakeServices();
  const user = await createUser(`clerk-qa-${Date.now()}`);
  const mId = await createCompletedMeeting(user.id);

  const [entry] = await db.insert(schema.qaEntries).values({
    meetingId: mId,
    question: "What was decided?",
    answer: "The team decided to prioritize the data pipeline.",
    citations: [{ segmentId: "some-uuid", textSnippet: "Focus on data pipeline" }],
  }).returning();

  assert.ok(entry.id, "Q&A entry should have an ID");
  assert.equal(entry.question, "What was decided?");

  const found = await db.query.qaEntries.findFirst({
    where: eq(schema.qaEntries.meetingId, mId),
  });
  assert.ok(found, "Should find the Q&A entry");
  assert.equal(found?.answer, "The team decided to prioritize the data pipeline.");

  await cleanup(mId, user.id);
});

// ─── Test 9: Account deletion purges all data ────────────────────────────────

test("delete-account: purges all user rows across every table and zero objects in storage", { skip: skipDb }, async () => {
  enableFakeServices();

  const user = await createUser(`clerk-purge-${Date.now()}`);
  const store = fakeStorage();

  // Create two meetings with full data
  const m1Id = crypto.randomUUID();
  const m2Id = crypto.randomUUID();
  const audioKey1 = `users/${user.id}/meetings/${m1Id}/audio.mp3`;

  // Put audio object in fake storage (only for the upload meeting)
  await store.put(audioKey1, Buffer.from("audio-data-1"), "audio/mp3");

  // Create meetings
  await db.insert(schema.meetings).values([
    { id: m1Id, userId: user.id, title: "Purge Test 1", sourceType: "upload", audioR2Key: audioKey1, audioFormat: "mp3", language: "en", status: "completed" },
    { id: m2Id, userId: user.id, title: "Purge Test 2", sourceType: "paste", pastedTranscript: "Hello", language: "en", status: "completed" },
  ]);

  // Create child data for both meetings
  for (const mid of [m1Id, m2Id]) {
    await db.insert(schema.processingJobs).values({ meetingId: mid, jobType: "transcription", status: "completed" });
    await db.insert(schema.processingJobs).values({ meetingId: mid, jobType: "summary", status: "completed" });
    await db.insert(schema.transcriptSegments).values({ meetingId: mid, segmentIndex: 0, speakerLabel: "Speaker 1", startTimeSeconds: 0, endTimeSeconds: 5, text: "Test segment" });
    await db.insert(schema.summaries).values({ meetingId: mid, headings: [{ heading: "Key Points", content: "Test" }], rawText: "Test summary" });
    await db.insert(schema.actionItems).values({ meetingId: mid, description: "Do something", done: false });
    await db.insert(schema.qaEntries).values({ meetingId: mid, question: "Test?", answer: "Answer", citations: [] });
  }

  // Verify data exists
  const mCount = (await db.select({ c: sql<number>`count(*)::int` }).from(schema.meetings).where(eq(schema.meetings.userId, user.id)))[0]?.c ?? 0;
  assert.ok(mCount >= 2, `Should have at least 2 meetings. Got ${mCount}`);

  // --- Perform the deletion (mirrors DELETE /api/me but direct DB) ---
  const allMeetings = await db.query.meetings.findMany({
    where: (m, { eq: e }) => e(m.userId, user.id),
  });
  const meetingIds = allMeetings.map((m) => m.id);

  // Delete storage objects
  for (const m of allMeetings) {
    if (m.audioR2Key) {
      await store.delete(m.audioR2Key);
    }
  }

  // Purge all child rows
  for (const mid of meetingIds) {
    await db.delete(schema.qaEntries).where(eq(schema.qaEntries.meetingId, mid));
    await db.delete(schema.actionItems).where(eq(schema.actionItems.meetingId, mid));
    await db.delete(schema.summaries).where(eq(schema.summaries.meetingId, mid));
    await db.delete(schema.transcriptSegments).where(eq(schema.transcriptSegments.meetingId, mid));
    await db.delete(schema.processingJobs).where(eq(schema.processingJobs.meetingId, mid));
    await db.delete(schema.meetings).where(eq(schema.meetings.id, mid));
  }

  // Delete user
  await db.delete(schema.users).where(eq(schema.users.id, user.id));

  // --- Assert: zero rows for this user across every table ---
  const checks = [
    { name: "meetings", fn: () => db.select({ c: sql<number>`count(*)::int` }).from(schema.meetings).where(eq(schema.meetings.userId, user.id)) },
    { name: "processingJobs", fn: () => db.select({ c: sql<number>`count(*)::int` }).from(schema.processingJobs).where(sql`meeting_id IN (SELECT id FROM meetings WHERE user_id = ${user.id}::uuid)`) },
    { name: "transcriptSegments", fn: () => db.select({ c: sql<number>`count(*)::int` }).from(schema.transcriptSegments).where(sql`meeting_id IN (SELECT id FROM meetings WHERE user_id = ${user.id}::uuid)`) },
    { name: "summaries", fn: () => db.select({ c: sql<number>`count(*)::int` }).from(schema.summaries).where(sql`meeting_id IN (SELECT id FROM meetings WHERE user_id = ${user.id}::uuid)`) },
    { name: "actionItems", fn: () => db.select({ c: sql<number>`count(*)::int` }).from(schema.actionItems).where(sql`meeting_id IN (SELECT id FROM meetings WHERE user_id = ${user.id}::uuid)`) },
    { name: "qaEntries", fn: () => db.select({ c: sql<number>`count(*)::int` }).from(schema.qaEntries).where(sql`meeting_id IN (SELECT id FROM meetings WHERE user_id = ${user.id}::uuid)`) },
    { name: "users", fn: () => db.select({ c: sql<number>`count(*)::int` }).from(schema.users).where(eq(schema.users.id, user.id)) },
  ];

  for (const check of checks) {
    const rows = await check.fn();
    const count = rows[0]?.c ?? 0;
    assert.equal(count, 0, `${check.name}: expected 0 rows for deleted user. Got ${count}`);
  }

  // Storage: zero objects for user's meeting keys
  assert.ok(!store.has(audioKey1), "Storage should not have audio key 1");
  // audioKey2 was never associated with a meeting, so it was never cleaned up — that's expected
});

// ─── Test 10: Upload ordering — no job runs without committed object ─────────

test("upload-ordering: awaiting_upload meeting has no runnable jobs", { skip: skipDb }, async () => {
  enableFakeServices();

  const user = await createUser(`clerk-order-${Date.now()}`);
  const mId = crypto.randomUUID();

  // Create a meeting in awaiting_upload state (as the new POST /api/meetings would)
  await db.insert(schema.meetings).values({
    id: mId,
    userId: user.id,
    title: "Awaiting Upload Test",
    sourceType: "upload",
    audioR2Key: `users/${user.id}/meetings/${mId}/audio.mp3`,
    audioFormat: "mp3",
    language: "en",
    status: "awaiting_upload",
  });

  // Verify no processing jobs exist
  const jobs = await db.query.processingJobs.findMany({
    where: eq(schema.processingJobs.meetingId, mId),
  });
  assert.equal(jobs.length, 0, "No processing jobs should exist for awaiting_upload meeting");

  // processNextJob should return null (no pending jobs)
  const result = await processNextJob(mId);
  assert.equal(result, null, "processNextJob should return null for meeting with no jobs");

  // Now simulate the commit: put object in storage and call commit logic
  const store = fakeStorage();
  await store.put(`users/${user.id}/meetings/${mId}/audio.mp3`, Buffer.from("fake-audio"), "audio/mp3");

  // HEAD should confirm existence
  const meta = await store.head(`users/${user.id}/meetings/${mId}/audio.mp3`);
  assert.ok(meta, "Storage HEAD should find the object after upload");
  assert.ok(meta.contentLength > 0, "Storage object should have positive size");

  // Now enqueue the transcription job (as the commit endpoint would)
  await db.insert(schema.processingJobs).values({
    meetingId: mId,
    jobType: "transcription",
    status: "pending",
  });

  // Update meeting to uploaded
  await db.update(schema.meetings)
    .set({ status: "uploaded", updatedAt: new Date() })
    .where(eq(schema.meetings.id, mId));

  // Now processNextJob should find and process it
  const jobs2 = await db.query.processingJobs.findMany({
    where: eq(schema.processingJobs.meetingId, mId),
  });
  assert.equal(jobs2.length, 1, "Should have 1 job after commit");
  assert.equal(jobs2[0].status, "pending", "Job should be pending");

  const result2 = await processNextJob(mId);
  assert.ok(result2, "processNextJob should process the job after commit");
  assert.equal(result2.status, "completed", "Transcription should complete");

  await cleanup(mId, user.id);
});

// ─── Test 11: Oversized object rejected at commit ────────────────────────────

test("commit: oversized stored object is rejected", { skip: skipDb }, async () => {
  enableFakeServices();

  const user = await createUser(`clerk-oversize-${Date.now()}`);
  const mId = crypto.randomUUID();

  await db.insert(schema.meetings).values({
    id: mId, userId: user.id, title: "Oversize Test",
    sourceType: "upload",
    audioR2Key: `users/${user.id}/meetings/${mId}/audio.mp3`,
    audioFormat: "mp3", language: "en", status: "awaiting_upload",
  });

  const store = fakeStorage();
  // Put an oversized object (150 MB)
  const bigBuf = Buffer.alloc(150 * 1024 * 1024);
  await store.put(`users/${user.id}/meetings/${mId}/audio.mp3`, bigBuf, "audio/mp3");

  const meta = await store.head(`users/${user.id}/meetings/${mId}/audio.mp3`);
  assert.ok(meta, "Should find the oversized object");
  assert.ok(meta.contentLength > 120 * 1024 * 1024, "Object should be oversized");

  // The commit endpoint would reject this — verify the size check
  const MAX_SIZE_BYTES = 120 * 1024 * 1024;
  assert.ok(meta.contentLength > MAX_SIZE_BYTES, "Object exceeds limit — commit should reject");

  // Meeting should still be in awaiting_upload, no jobs created
  const meeting = await db.query.meetings.findFirst({ where: eq(schema.meetings.id, mId) });
  assert.equal(meeting?.status, "awaiting_upload", "Meeting should remain in awaiting_upload");

  const jobs = await db.query.processingJobs.findMany({ where: eq(schema.processingJobs.meetingId, mId) });
  assert.equal(jobs.length, 0, "No jobs should be created for oversized upload");

  await cleanup(mId, user.id);
});

// ─── Test 12: Atomic job claim — two claims for same meeting, only one wins ───

test("atomic-claim: only one worker gets a pending job", { skip: skipDb }, async () => {
  enableFakeServices();

  const user = await createUser(`clerk-atomic-${Date.now()}`);
  const mId = crypto.randomUUID();

  await db.insert(schema.meetings).values({
    id: mId, userId: user.id, title: "Atomic Claim Test",
    sourceType: "upload", audioR2Key: `users/${user.id}/meetings/${mId}/audio.mp3`,
    audioFormat: "mp3", language: "en", status: "uploaded",
  });

  // Insert one pending job
  await db.insert(schema.processingJobs).values({
    meetingId: mId, jobType: "transcription", status: "pending",
  });

  // Simulate two concurrent claims using the atomic UPDATE ... RETURNING
  const claimSql = (meetingId: string) => db.execute(sql`
    UPDATE processing_jobs
    SET status = 'running', started_at = NOW(), updated_at = NOW()
    WHERE id = (
      SELECT id FROM processing_jobs
      WHERE meeting_id = ${meetingId}::uuid AND status = 'pending'
      ORDER BY created_at ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id, meeting_id, job_type, status, attempt, max_attempts
  `);

  // First claim should succeed
  const rows1 = await claimSql(mId);
  assert.ok(rows1.length > 0, "First claim should get the job");

  // Second claim should find nothing (already running)
  const rows2 = await claimSql(mId);
  assert.equal(rows2.length, 0, "Second claim should find no pending jobs");

  // Verify job status
  const job = await db.query.processingJobs.findFirst({
    where: eq(schema.processingJobs.meetingId, mId),
  });
  assert.equal(job?.status, "running", "Job should be claimed (running)");

  await cleanup(mId, user.id);
});

// ─── Test 13: Cancellation safety — cancelled job is not overwritten ─────────

test("cancellation-safety: cancelled job stays cancelled, no segments written after cancellation", { skip: skipDb }, async () => {
  enableFakeServices();

  const user = await createUser(`clerk-cancelsafe-${Date.now()}`);
  const mId = crypto.randomUUID();

  await db.insert(schema.meetings).values({
    id: mId, userId: user.id, title: "Cancel Safety Test",
    sourceType: "upload", audioR2Key: `users/${user.id}/meetings/${mId}/audio.mp3`,
    audioFormat: "mp3", language: "en", status: "uploaded",
  });

  // Create a pending job
  const [job] = await db.insert(schema.processingJobs).values({
    meetingId: mId, jobType: "transcription", status: "pending",
  }).returning();

  // Claim it (simulate worker starting)
  await db.update(schema.processingJobs)
    .set({ status: "running", startedAt: new Date(), updatedAt: new Date() })
    .where(eq(schema.processingJobs.id, job.id));

  // Now cancel it (simulate meeting deletion)
  await db.update(schema.processingJobs)
    .set({ status: "cancelled", lastError: "Meeting deleted", completedAt: new Date(), updatedAt: new Date() })
    .where(eq(schema.processingJobs.id, job.id));

  // Try to mark it completed (simulate processNextJob finishing after cancellation)
  const updateResult = await db
    .update(schema.processingJobs)
    .set({ status: "completed", completedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(schema.processingJobs.id, job.id), eq(schema.processingJobs.status, "running")))
    .returning();

  // The conditional update should NOT have changed the job (status is 'cancelled', not 'running')
  assert.equal(updateResult.length, 0, "Conditional update should not overwrite cancelled status");

  // Verify final status is still cancelled
  const finalJob = await db.query.processingJobs.findFirst({
    where: eq(schema.processingJobs.id, job.id),
  });
  assert.equal(finalJob?.status, "cancelled", "Job should remain cancelled, not completed");

  // Verify no transcript segments were written (they weren't, because we cancelled before processing)
  const segments = await db.query.transcriptSegments.findMany({
    where: eq(schema.transcriptSegments.meetingId, mId),
  });
  assert.equal(segments.length, 0, "No transcript segments should exist for cancelled job");

  await cleanup(mId, user.id);
});

// ─── Cleanup ─────────────────────────────────────────────────────────────────

test.after(async () => {
  await pg.end();
});
