import test from "node:test";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { skipDb } from "./db-env.ts";

process.env.FAKE_SERVICES = "true";
process.env.CRON_SECRET = "test-cron-secret";

type Database = (typeof import("../db/index.ts"))["db"];
type Schema = typeof import("../db/schema.ts");

async function createUser() {
  const { db, schema } = await import("../db/index.ts");
  const [user] = await db.insert(schema.users).values({
    clerkId: `meeting-create-${Date.now()}-${Math.random()}`,
  }).returning();
  return { db, schema, user };
}

async function cleanup(
  db: Database,
  schema: Schema,
  meetingId: string,
  userId: string,
) {
  await db.delete(schema.actionItems).where(eq(schema.actionItems.meetingId, meetingId));
  await db.delete(schema.summaries).where(eq(schema.summaries.meetingId, meetingId));
  await db.delete(schema.transcriptSegments).where(eq(schema.transcriptSegments.meetingId, meetingId));
  await db.delete(schema.processingJobs).where(eq(schema.processingJobs.meetingId, meetingId));
  await db.delete(schema.meetings).where(eq(schema.meetings.id, meetingId));
  await db.delete(schema.users).where(eq(schema.users.id, userId));
}

function pasteInput(meetingId: string, userId: string) {
  return {
    id: meetingId,
    userId,
    title: "Pasted pipeline",
    language: "en",
    transcript: "Speaker 1: We decided to ship on Friday.",
    privateNotes: "Emphasise the Friday timing",
    summaryLanguage: "ja",
  };
}

test("the create route gives its post-response drain a 60-second budget", async () => {
  const route = await import("../app/api/meetings/route.ts");
  assert.equal(route.runtime, "nodejs");
  assert.equal(route.maxDuration, 60);
});

test("paste creation commits one initial stage and schedules its drain", { skip: skipDb }, async () => {
  const { db, schema, user } = await createUser();
  const meetingId = crypto.randomUUID();
  let scheduled = 0;
  try {
    const { enableFakeServices } = await import("../lib/services/index.ts");
    enableFakeServices();
    const { createPastedMeeting } = await import("../lib/services/meeting-creation.ts");
    const triggered = await createPastedMeeting(pasteInput(meetingId, user.id), () => {
      scheduled += 1;
      return true;
    });
    assert.equal(triggered, true);
    assert.equal(scheduled, 1);

    const jobs = await db.query.processingJobs.findMany({
      where: eq(schema.processingJobs.meetingId, meetingId),
    });
    assert.deepEqual(jobs.map((job) => [job.jobType, job.status]), [["summary", "pending"]]);
    const segments = await db.query.transcriptSegments.findMany({
      where: eq(schema.transcriptSegments.meetingId, meetingId),
    });
    assert.equal(segments.length, 1);

    const { processNextJob } = await import("../lib/services/pipeline.ts");
    assert.equal((await processNextJob(meetingId))?.jobType, "summary");
    assert.equal((await processNextJob(meetingId))?.jobType, "action_items");
    const completed = await db.query.meetings.findFirst({
      where: eq(schema.meetings.id, meetingId),
    });
    assert.equal(completed?.status, "completed");
    assert.equal(completed?.privateNotes, "Emphasise the Friday timing");
    assert.equal(completed?.summaryLanguage, "ja");
  } finally {
    await cleanup(db, schema, meetingId, user.id);
  }
});

test("paste creation rolls back every row when the initial job fails", { skip: skipDb }, async () => {
  const { db, schema, user } = await createUser();
  const meetingId = crypto.randomUUID();
  let scheduled = 0;
  await db.$client.unsafe("DROP TRIGGER IF EXISTS amet_fail_paste_create ON processing_jobs");
  await db.$client.unsafe("DROP FUNCTION IF EXISTS amet_fail_paste_create()");
  try {
    await db.$client.unsafe(`
      CREATE FUNCTION amet_fail_paste_create() RETURNS trigger
      LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'forced paste creation failure';
      END;
      $$
    `);
    await db.$client.unsafe(`
      CREATE TRIGGER amet_fail_paste_create
      BEFORE INSERT ON processing_jobs
      FOR EACH ROW EXECUTE FUNCTION amet_fail_paste_create()
    `);

    const { createPastedMeeting } = await import("../lib/services/meeting-creation.ts");
    await assert.rejects(
      () => createPastedMeeting(pasteInput(meetingId, user.id), () => {
        scheduled += 1;
        return true;
      }),
    );
    assert.equal(scheduled, 0);
    assert.equal(
      await db.query.meetings.findFirst({ where: eq(schema.meetings.id, meetingId) }),
      undefined,
    );
    assert.equal(
      (await db.query.transcriptSegments.findMany({ where: eq(schema.transcriptSegments.meetingId, meetingId) })).length,
      0,
    );
  } finally {
    await db.$client.unsafe("DROP TRIGGER IF EXISTS amet_fail_paste_create ON processing_jobs");
    await db.$client.unsafe("DROP FUNCTION IF EXISTS amet_fail_paste_create()");
    await cleanup(db, schema, meetingId, user.id);
  }
});

test("legacy paste action items wait for summary completion", { skip: skipDb }, async () => {
  const { db, schema, user } = await createUser();
  const meetingId = crypto.randomUUID();
  await db.insert(schema.meetings).values({
    id: meetingId,
    userId: user.id,
    title: "Legacy paste jobs",
    sourceType: "paste",
    status: "processing",
  });
  await db.insert(schema.processingJobs).values([
    { meetingId, jobType: "summary", status: "pending" },
    { meetingId, jobType: "action_items", status: "pending" },
  ]);
  try {
    const { claimJob } = await import("../lib/services/pipeline.ts");
    const summary = await claimJob(meetingId);
    assert.equal(summary?.jobType, "summary");
    assert.equal(await claimJob(meetingId), null);

    await db.update(schema.processingJobs)
      .set({ status: "completed", completedAt: new Date() })
      .where(eq(schema.processingJobs.id, summary!.id));
    assert.equal((await claimJob(meetingId))?.jobType, "action_items");
  } finally {
    await cleanup(db, schema, meetingId, user.id);
  }
});
