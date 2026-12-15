// ─── Recoverable-meeting tests: retry resets and fresh upload URLs ──────────
//
// Run: npx tsx --test tests/retry.test.ts
// DATABASE_URL with migrations applied is required; the tests run against
// fake services and never touch real storage or APIs.

import test from "node:test";
import assert from "node:assert/strict";

process.env.FAKE_SERVICES = "true";
// Keeps the in-process worker loop off, so the pool can idle out and the
// runner exits (same pattern as the cron tests).
process.env.CRON_SECRET = "test-cron-secret";

interface Fixtures {
  userId: string;
  meetingId: string;
}

async function makeMeeting(
  overrides: Partial<{
    status: string;
    sourceType: string;
    audioFormat: string | null;
    audioR2Key: string | null;
  }> = {},
): Promise<Fixtures> {
  const { db, schema } = await import("../db/index.ts");
  const [user] = await db
    .insert(schema.users)
    .values({
      clerkId: `retry-test-${Date.now()}-${Math.random()}`,
      email: "retry@test.example.com",
    })
    .returning();
  const [meeting] = await db
    .insert(schema.meetings)
    .values({
      userId: user.id,
      title: "Recoverable meeting",
      sourceType: overrides.sourceType ?? "upload",
      audioR2Key:
        overrides.audioR2Key ?? `users/${user.id}/meetings/x/audio.mp3`,
      audioFormat: overrides.audioFormat ?? "mp3",
      status: overrides.status ?? "awaiting_upload",
    })
    .returning();
  return { userId: user.id, meetingId: meeting.id };
}

async function cleanup({ userId, meetingId }: Fixtures): Promise<void> {
  const { db, schema } = await import("../db/index.ts");
  const { eq } = await import("drizzle-orm");
  await db
    .delete(schema.processingJobs)
    .where(eq(schema.processingJobs.meetingId, meetingId));
  await db
    .delete(schema.transcriptSegments)
    .where(eq(schema.transcriptSegments.meetingId, meetingId));
  await db
    .delete(schema.summaries)
    .where(eq(schema.summaries.meetingId, meetingId));
  await db
    .delete(schema.actionItems)
    .where(eq(schema.actionItems.meetingId, meetingId));
  await db.delete(schema.meetings).where(eq(schema.meetings.id, meetingId));
  await db.delete(schema.users).where(eq(schema.users.id, userId));
}

const connectionString = process.env.DATABASE_URL;
const skipDb = !connectionString;

test("retry: a failed job gets a fresh attempt budget and the meeting recovers", { skip: skipDb }, async () => {
  const { db, schema } = await import("../db/index.ts");
  const { retryFailedJobs } = await import("../lib/services/recovery.ts");
  const fixtures = await makeMeeting({ status: "failed" });
  const [job] = await db
    .insert(schema.processingJobs)
    .values({
      meetingId: fixtures.meetingId,
      jobType: "transcription",
      status: "failed",
      attempt: 3,
      maxAttempts: 3,
      lastError: "Groq transcription failed (503): busy",
    })
    .returning();

  try {
    const outcome = await retryFailedJobs(fixtures.meetingId, fixtures.userId);
    assert.equal(outcome.ok, true);
    assert.equal(outcome.retried, 1);

    const stored = await db.query.processingJobs.findFirst({
      where: (j, { eq: e }) => e(j.id, job.id),
    });
    assert.equal(stored?.status, "pending");
    assert.equal(
      stored?.attempt,
      1,
      "a manual retry must restore the full attempt budget",
    );
    assert.equal(stored?.lastError, null);

    const meeting = await db.query.meetings.findFirst({
      where: (m, { eq: e }) => e(m.id, fixtures.meetingId),
    });
    assert.equal(meeting?.status, "processing");
  } finally {
    await cleanup(fixtures);
  }
});

test("retry: an unknown meeting is not found", { skip: skipDb }, async () => {
  const { retryFailedJobs } = await import("../lib/services/recovery.ts");
  const outcome = await retryFailedJobs(
    "00000000-0000-0000-0000-000000000000",
    "00000000-0000-0000-0000-000000000000",
  );
  assert.equal(outcome.ok, false);
  assert.equal(outcome.status, 404);
});

test("upload-url: an awaiting_upload meeting gets a fresh presigned URL", { skip: skipDb }, async () => {
  const { freshUploadUrl } = await import("../lib/services/recovery.ts");
  const fixtures = await makeMeeting();

  try {
    const outcome = await freshUploadUrl(fixtures.meetingId, fixtures.userId);
    assert.equal(outcome.ok, true);
    if (outcome.ok) {
      assert.match(outcome.uploadUrl, /^(https?:|fake-upload:)/);
      assert.equal(outcome.contentType, "audio/mpeg");
    }
  } finally {
    await cleanup(fixtures);
  }
});

test("upload-url: a meeting that already uploaded is not re-issued a URL", { skip: skipDb }, async () => {
  const { freshUploadUrl } = await import("../lib/services/recovery.ts");
  const fixtures = await makeMeeting({ status: "uploaded" });

  try {
    const outcome = await freshUploadUrl(fixtures.meetingId, fixtures.userId);
    assert.equal(outcome.ok, false);
    if (!outcome.ok) assert.equal(outcome.status, 409);
  } finally {
    await cleanup(fixtures);
  }
});

test("upload-url: a paste meeting has no audio to upload", { skip: skipDb }, async () => {
  const { freshUploadUrl } = await import("../lib/services/recovery.ts");
  const fixtures = await makeMeeting({
    sourceType: "paste",
    audioFormat: null,
    audioR2Key: null,
  });

  try {
    const outcome = await freshUploadUrl(fixtures.meetingId, fixtures.userId);
    assert.equal(outcome.ok, false);
    if (!outcome.ok) assert.equal(outcome.status, 400);
  } finally {
    await cleanup(fixtures);
  }
});

test("pipeline: an over-limit stored file fails fast with re-encode guidance", { skip: skipDb }, async () => {
  const { db, schema } = await import("../db/index.ts");
  const { eq } = await import("drizzle-orm");
  const { enableFakeServices } = await import("../lib/services/index.ts");
  const { processNextJob } = await import("../lib/services/pipeline.ts");
  enableFakeServices();

  // The cap only applies when Groq is the configured transcriber.
  process.env.GROQ_MAX_FILE_MB = "1";
  process.env.TRANSCRIBER = "groq";
  const fixtures = await makeMeeting({ status: "uploaded" });
  const { db: db2 } = await import("../db/index.ts");
  await db2
    .update(schema.meetings)
    .set({ audioSizeBytes: 2 * 1024 * 1024 })
    .where(eq(schema.meetings.id, fixtures.meetingId));
  const [job] = await db
    .insert(schema.processingJobs)
    .values({ meetingId: fixtures.meetingId, jobType: "transcription", status: "pending" })
    .returning();

  try {
    const result = await processNextJob(fixtures.meetingId);
    assert.equal(result?.status, "pending", "first failure stays retryable");
    assert.match(result?.lastError ?? "", /per-request transcription limit[\s\S]*Re-encode/);

    // Exhaust the attempts: the meeting must end failed-but-recoverable,
    // carrying the guidance the user needs.
    await processNextJob(fixtures.meetingId);
    const final = await processNextJob(fixtures.meetingId);
    assert.equal(final?.status, "failed");
    assert.match(final?.lastError ?? "", /Re-encode/);

    const meeting = await db.query.meetings.findFirst({
      where: (m, { eq: e }) => e(m.id, fixtures.meetingId),
    });
    assert.equal(meeting?.status, "failed");

    const storedJob = await db.query.processingJobs.findFirst({
      where: (j, { eq: e }) => e(j.id, job.id),
    });
    assert.equal(storedJob?.status, "failed");
  } finally {
    delete process.env.GROQ_MAX_FILE_MB;
    delete process.env.TRANSCRIBER;
    await cleanup(fixtures);
  }
});

test("upload limit: follows the configured transcriber", async () => {
  const { uploadLimitBytes } = await import("../lib/services/index.ts");
  const prevTranscriber = process.env.TRANSCRIBER;
  const prevMax = process.env.GROQ_MAX_FILE_MB;

  try {
    process.env.TRANSCRIBER = "local";
    assert.equal(
      uploadLimitBytes(),
      null,
      "local Whisper has no per-request cap",
    );

    process.env.TRANSCRIBER = "groq";
    process.env.GROQ_MAX_FILE_MB = "25";
    assert.equal(uploadLimitBytes(), 25 * 1024 * 1024);

    process.env.GROQ_MAX_FILE_MB = "100";
    assert.equal(uploadLimitBytes(), 100 * 1024 * 1024);
  } finally {
    if (prevTranscriber === undefined) delete process.env.TRANSCRIBER;
    else process.env.TRANSCRIBER = prevTranscriber;
    if (prevMax === undefined) delete process.env.GROQ_MAX_FILE_MB;
    else process.env.GROQ_MAX_FILE_MB = prevMax;
  }
});

test("metadata: edits while awaiting_upload are saved", { skip: skipDb }, async () => {
  const { db } = await import("../db/index.ts");
  const { updateUploadMetadata } = await import("../lib/services/recovery.ts");
  const fixtures = await makeMeeting();

  try {
    const outcome = await updateUploadMetadata(fixtures.meetingId, fixtures.userId, {
      title: "Renamed planning",
      language: "es",
    });
    assert.equal(outcome.ok, true);

    const meeting = await db.query.meetings.findFirst({
      where: (m, { eq: e }) => e(m.id, fixtures.meetingId),
    });
    assert.equal(meeting?.title, "Renamed planning");
    assert.equal(meeting?.language, "es");
  } finally {
    await cleanup(fixtures);
  }
});

test("metadata: an uploaded meeting can no longer be edited this way", { skip: skipDb }, async () => {
  const { updateUploadMetadata } = await import("../lib/services/recovery.ts");
  const fixtures = await makeMeeting({ status: "uploaded" });

  try {
    const outcome = await updateUploadMetadata(fixtures.meetingId, fixtures.userId, {
      title: "Too late",
    });
    assert.equal(outcome.ok, false);
    if (!outcome.ok) assert.equal(outcome.status, 409);
  } finally {
    await cleanup(fixtures);
  }
});

test("metadata: a blank title is refused", { skip: skipDb }, async () => {
  const { updateUploadMetadata } = await import("../lib/services/recovery.ts");
  const fixtures = await makeMeeting();

  try {
    const outcome = await updateUploadMetadata(fixtures.meetingId, fixtures.userId, {
      title: "   ",
    });
    assert.equal(outcome.ok, false);
    if (!outcome.ok) assert.equal(outcome.status, 400);
  } finally {
    await cleanup(fixtures);
  }
});
