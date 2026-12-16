import test from "node:test";
import assert from "node:assert/strict";
import { eq, inArray } from "drizzle-orm";
import { skipDb } from "./db-env.ts";

process.env.FAKE_SERVICES = "true";
process.env.CRON_SECRET = "test-cron-secret";

type Database = (typeof import("../db/index.ts"))["db"];
type Schema = typeof import("../db/schema.ts");

async function createUser() {
  const { db, schema } = await import("../db/index.ts");
  const { enableFakeServices } = await import("../lib/services/index.ts");
  enableFakeServices();
  const [user] = await db.insert(schema.users).values({
    clerkId: `account-purge-${Date.now()}-${Math.random()}`,
  }).returning();
  return { db, schema, user };
}

async function cleanup(
  db: Database,
  schema: Schema,
  meetingIds: string[],
  userId: string,
) {
  if (meetingIds.length > 0) {
    await db.delete(schema.meetingShares).where(inArray(schema.meetingShares.meetingId, meetingIds));
    await db.delete(schema.qaEntries).where(inArray(schema.qaEntries.meetingId, meetingIds));
    await db.delete(schema.actionItems).where(inArray(schema.actionItems.meetingId, meetingIds));
    await db.delete(schema.summaries).where(inArray(schema.summaries.meetingId, meetingIds));
    await db.delete(schema.transcriptSegments).where(inArray(schema.transcriptSegments.meetingId, meetingIds));
    await db.delete(schema.processingJobs).where(inArray(schema.processingJobs.meetingId, meetingIds));
    await db.delete(schema.meetings).where(inArray(schema.meetings.id, meetingIds));
  }
  await db.delete(schema.summaryTemplates).where(eq(schema.summaryTemplates.userId, userId));
  await db.delete(schema.users).where(eq(schema.users.id, userId));
}

async function addChildren(
  db: Database,
  schema: Schema,
  meetingId: string,
  jobStatus = "completed",
) {
  await db.insert(schema.processingJobs).values({ meetingId, jobType: "summary", status: jobStatus });
  await db.insert(schema.transcriptSegments).values({
    meetingId,
    segmentIndex: 0,
    startTimeSeconds: 0,
    endTimeSeconds: 5,
    text: "A transcript to purge",
  });
  await db.insert(schema.summaries).values({
    meetingId,
    headings: [{ heading: "Key Points", content: "A summary to purge" }],
    rawText: "A summary to purge",
  });
  await db.insert(schema.actionItems).values({ meetingId, description: "An action to purge" });
  await db.insert(schema.qaEntries).values({
    meetingId,
    question: "Question?",
    answer: "Answer",
    citations: [],
  });
  await db.insert(schema.meetingShares).values({
    meetingId,
    tokenHash: crypto.randomUUID(),
  });
}

test("account purge removes every owned row and recording", { skip: skipDb }, async () => {
  const { db, schema, user } = await createUser();
  const meetingIds = [crypto.randomUUID(), crypto.randomUUID()];
  const audioKey = `users/${user.id}/meetings/${meetingIds[0]}/audio.mp3`;
  const [template] = await db.insert(schema.summaryTemplates).values({
    userId: user.id,
    name: "Account purge template",
    headings: ["Key Points"],
  }).returning();
  await db.insert(schema.meetings).values([
    {
      id: meetingIds[0],
      userId: user.id,
      title: "Recording",
      sourceType: "upload",
      audioR2Key: audioKey,
      privateNotes: "Private recording guidance",
      summaryTemplateId: template.id,
      status: "completed",
    },
    {
      id: meetingIds[1],
      userId: user.id,
      title: "Paste",
      sourceType: "paste",
      privateNotes: "Private paste guidance",
      summaryTemplateId: template.id,
      status: "completed",
    },
  ]);
  for (const meetingId of meetingIds) await addChildren(db, schema, meetingId);
  const { fakeStorage } = await import("../lib/services/index.ts");
  await fakeStorage().put(audioKey, Buffer.from("audio"), "audio/mpeg");

  try {
    const { hardDeleteAccount } = await import("../lib/services/account-deletion.ts");
    await hardDeleteAccount(user.id);
    await hardDeleteAccount(user.id);

    assert.equal(await db.query.users.findFirst({ where: eq(schema.users.id, user.id) }), undefined);
    assert.equal((await db.query.meetings.findMany({ where: inArray(schema.meetings.id, meetingIds) })).length, 0);
    for (const table of [
      schema.meetingShares,
      schema.qaEntries,
      schema.actionItems,
      schema.summaries,
      schema.transcriptSegments,
      schema.processingJobs,
    ]) {
      assert.equal(
        (await db.select({ id: table.id }).from(table).where(inArray(table.meetingId, meetingIds))).length,
        0,
      );
    }
    assert.equal(
      (await db.query.summaryTemplates.findMany({ where: eq(schema.summaryTemplates.userId, user.id) })).length,
      0,
    );
    assert.equal(fakeStorage().has(audioKey), false);
  } finally {
    await cleanup(db, schema, meetingIds, user.id);
  }
});

test("storage failure rolls back the entire account purge", { skip: skipDb }, async () => {
  const { db, schema, user } = await createUser();
  const meetingId = crypto.randomUUID();
  const audioKey = `users/${user.id}/meetings/${meetingId}/audio.mp3`;
  await db.insert(schema.meetings).values({
    id: meetingId,
    userId: user.id,
    title: "Retry deletion",
    sourceType: "upload",
    audioR2Key: audioKey,
    status: "processing",
  });
  await addChildren(db, schema, meetingId, "pending");
  const { fakeStorage } = await import("../lib/services/index.ts");
  const store = fakeStorage();
  await store.put(audioKey, Buffer.from("audio"), "audio/mpeg");
  const originalDelete = store.delete.bind(store);
  store.delete = async () => {
    throw new Error("forced storage outage");
  };

  try {
    const { AccountStorageDeletionError, hardDeleteAccount } = await import("../lib/services/account-deletion.ts");
    await assert.rejects(
      () => hardDeleteAccount(user.id),
      (error) => error instanceof AccountStorageDeletionError && error.failedCount === 1,
    );
    assert.ok(await db.query.users.findFirst({ where: eq(schema.users.id, user.id) }));
    assert.ok(await db.query.meetings.findFirst({ where: eq(schema.meetings.id, meetingId) }));
    assert.ok(await db.query.summaries.findFirst({ where: eq(schema.summaries.meetingId, meetingId) }));
    assert.ok(await db.query.transcriptSegments.findFirst({ where: eq(schema.transcriptSegments.meetingId, meetingId) }));
    const job = await db.query.processingJobs.findFirst({ where: eq(schema.processingJobs.meetingId, meetingId) });
    assert.equal(job?.status, "pending");

    store.delete = originalDelete;
    await hardDeleteAccount(user.id);
    assert.equal(await db.query.users.findFirst({ where: eq(schema.users.id, user.id) }), undefined);
    assert.equal(store.has(audioKey), false);
  } finally {
    store.delete = originalDelete;
    await cleanup(db, schema, [meetingId], user.id);
  }
});

test("account purge excludes a meeting created concurrently", { skip: skipDb }, async () => {
  const { db, schema, user } = await createUser();
  const firstId = crypto.randomUUID();
  const secondId = crypto.randomUUID();
  const firstKey = `users/${user.id}/meetings/${firstId}/audio.mp3`;
  const secondKey = `users/${user.id}/meetings/${secondId}/audio.mp3`;
  await db.insert(schema.meetings).values({
    id: firstId,
    userId: user.id,
    title: "Existing during deletion",
    sourceType: "upload",
    audioR2Key: firstKey,
    status: "awaiting_upload",
  });
  const { fakeStorage } = await import("../lib/services/index.ts");
  const store = fakeStorage();
  await store.put(firstKey, Buffer.from("first"), "audio/mpeg");
  const originalDelete = store.delete.bind(store);

  let notifyEntered!: () => void;
  const entered = new Promise<void>((resolve) => { notifyEntered = resolve; });
  let notifyRelease!: () => void;
  const released = new Promise<void>((resolve) => { notifyRelease = resolve; });
  let delayed = false;
  store.delete = async (key: string) => {
    if (!delayed) {
      delayed = true;
      notifyEntered();
      await released;
    }
    return originalDelete(key);
  };

  let deletion: Promise<void> | undefined;
  let insertion: Promise<{ outcome: string }> | undefined;
  try {
    const { hardDeleteAccount } = await import("../lib/services/account-deletion.ts");
    deletion = hardDeleteAccount(user.id);
    await entered;
    insertion = db.insert(schema.meetings).values({
      id: secondId,
      userId: user.id,
      title: "Concurrent meeting",
      sourceType: "upload",
      audioR2Key: secondKey,
      status: "awaiting_upload",
    }).returning().then(
      () => ({ outcome: "inserted" }),
      () => ({ outcome: "rejected" }),
    );

    await new Promise((resolve) => setTimeout(resolve, 25));
    notifyRelease();
    await deletion;
    assert.equal((await insertion).outcome, "rejected");
    assert.equal(await db.query.users.findFirst({ where: eq(schema.users.id, user.id) }), undefined);
    assert.equal((await db.query.meetings.findMany({ where: inArray(schema.meetings.id, [firstId, secondId]) })).length, 0);
    assert.equal(store.has(firstKey), false);
  } finally {
    notifyRelease();
    store.delete = originalDelete;
    await Promise.allSettled([deletion ?? Promise.resolve(), insertion ?? Promise.resolve()]);
    await cleanup(db, schema, [firstId, secondId], user.id);
  }
});
