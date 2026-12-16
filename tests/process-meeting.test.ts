import test from "node:test";
import assert from "node:assert/strict";
import { skipDb } from "./db-env.ts";

process.env.FAKE_SERVICES = "true";
process.env.CRON_SECRET = "test-cron-secret";

async function createMeeting(status: string) {
  const { db, schema } = await import("../db/index.ts");
  const [user] = await db.insert(schema.users).values({
    clerkId: `process-meeting-${Date.now()}-${Math.random()}`,
  }).returning();
  const [meeting] = await db.insert(schema.meetings).values({
    userId: user.id,
    title: `Manual ${status}`,
    sourceType: "upload",
    audioR2Key: `fake/${crypto.randomUUID()}.mp3`,
    status,
  }).returning();
  return { db, schema, user, meeting };
}

type Database = (typeof import("../db/index.ts"))["db"];
type Schema = typeof import("../db/schema.ts");

async function cleanup(
  db: Database,
  schema: Schema,
  meetingId: string,
  userId: string,
) {
  const { eq } = await import("drizzle-orm");
  await db.delete(schema.actionItems).where(eq(schema.actionItems.meetingId, meetingId));
  await db.delete(schema.summaries).where(eq(schema.summaries.meetingId, meetingId));
  await db.delete(schema.transcriptSegments).where(eq(schema.transcriptSegments.meetingId, meetingId));
  await db.delete(schema.processingJobs).where(eq(schema.processingJobs.meetingId, meetingId));
  await db.delete(schema.meetings).where(eq(schema.meetings.id, meetingId));
  await db.delete(schema.users).where(eq(schema.users.id, userId));
}

test("manual processing refuses to complete an awaiting upload", { skip: skipDb }, async () => {
  const { db, schema, user, meeting } = await createMeeting("awaiting_upload");
  try {
    const { advanceMeetingProcessing } = await import("../lib/services/pipeline.ts");
    const outcome = await advanceMeetingProcessing(meeting);
    assert.deepEqual(outcome, { kind: "awaiting_upload", status: "awaiting_upload" });
    const stored = await db.query.meetings.findFirst({
      where: (m, { eq }) => eq(m.id, meeting.id),
    });
    assert.ok(stored);
    assert.equal(stored.status, "awaiting_upload");
  } finally {
    await cleanup(db, schema, meeting.id, user.id);
  }
});

test("manual processing preserves state while the only job is running", { skip: skipDb }, async () => {
  const { db, schema, user, meeting } = await createMeeting("processing");
  await db.insert(schema.processingJobs).values({
    meetingId: meeting.id,
    jobType: "transcription",
    status: "running",
    startedAt: new Date(),
  });
  try {
    const { advanceMeetingProcessing } = await import("../lib/services/pipeline.ts");
    const outcome = await advanceMeetingProcessing(meeting);
    assert.deepEqual(outcome, { kind: "idle", status: "processing" });
    const stored = await db.query.meetings.findFirst({
      where: (m, { eq }) => eq(m.id, meeting.id),
    });
    assert.ok(stored);
    assert.equal(stored.status, "processing");
  } finally {
    await cleanup(db, schema, meeting.id, user.id);
  }
});

test("manual processing completes only a non-empty completed job set", { skip: skipDb }, async () => {
  const { db, schema, user, meeting } = await createMeeting("processing");
  await db.insert(schema.processingJobs).values({
    meetingId: meeting.id,
    jobType: "action_items",
    status: "completed",
    completedAt: new Date(),
  });
  try {
    const { advanceMeetingProcessing } = await import("../lib/services/pipeline.ts");
    const outcome = await advanceMeetingProcessing(meeting);
    assert.deepEqual(outcome, { kind: "completed", status: "completed" });
    const stored = await db.query.meetings.findFirst({
      where: (m, { eq }) => eq(m.id, meeting.id),
    });
    assert.ok(stored);
    assert.equal(stored.status, "completed");
  } finally {
    await cleanup(db, schema, meeting.id, user.id);
  }
});

test("manual processing returns fresh state after running a job", { skip: skipDb }, async () => {
  const { db, schema, user, meeting } = await createMeeting("uploaded");
  await db.insert(schema.processingJobs).values({
    meetingId: meeting.id,
    jobType: "transcription",
    status: "pending",
  });
  try {
    const { enableFakeServices } = await import("../lib/services/index.ts");
    enableFakeServices();
    const { advanceMeetingProcessing } = await import("../lib/services/pipeline.ts");
    const outcome = await advanceMeetingProcessing(meeting);
    assert.equal(outcome.kind, "processed");
    assert.equal(outcome.status, "processing");
    assert.equal(outcome.kind === "processed" && outcome.job.jobType, "transcription");
    const stored = await db.query.meetings.findFirst({
      where: (m, { eq }) => eq(m.id, meeting.id),
    });
    assert.ok(stored);
    assert.equal(stored.status, "processing");
  } finally {
    await cleanup(db, schema, meeting.id, user.id);
  }
});
