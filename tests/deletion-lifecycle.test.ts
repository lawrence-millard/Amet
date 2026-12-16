import test from "node:test";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { connectionString, skipDb } from "./db-env.ts";
import { db, schema } from "../db/index.ts";
import {
  enableFakeServices,
  fakeStorage,
} from "../lib/services/index.ts";
import {
  hardDeleteMeeting,
  MeetingStorageDeletionError,
} from "../lib/services/meeting-deletion.ts";

process.env.FAKE_SERVICES = "true";

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("code" in error && error.code === "23505") return true;
  return "cause" in error && isUniqueViolation(error.cause);
}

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
    await db
      .delete(schema.meetingShares)
      .where(eq(schema.meetingShares.meetingId, meeting.id));
    await db.delete(schema.meetings).where(eq(schema.meetings.id, meeting.id));
  }
  await db.delete(schema.summaryTemplates).where(eq(schema.summaryTemplates.userId, userId));
  await db.delete(schema.users).where(eq(schema.users.id, userId));
}

test.after(async () => {
  if (connectionString) await db.$client.end();
});

test("new schema fields enforce owner names and token hashes and reset deleted templates", { skip: skipDb }, async () => {
  const owner = await createUser("schema-owner");
  const otherUser = await createUser("schema-other");

  try {
    const [template] = await db
      .insert(schema.summaryTemplates)
      .values({
        userId: owner.id,
        name: "Weekly Review",
        headings: ["Decisions", "Next steps"],
      })
      .returning();
    assert.deepEqual(template.headings, ["Decisions", "Next steps"]);
    assert.ok(template.createdAt);
    assert.ok(template.updatedAt);

    await assert.rejects(
      db.insert(schema.summaryTemplates).values({
        userId: owner.id,
        name: "WEEKLY REVIEW",
        headings: [],
      }),
      isUniqueViolation,
    );
    await db.insert(schema.summaryTemplates).values({
      userId: otherUser.id,
      name: "weekly review",
      headings: [],
    });

    const [meeting] = await db
      .insert(schema.meetings)
      .values({
        userId: owner.id,
        title: "Schema lifecycle",
        privateNotes: "Private guidance",
        summaryTemplateId: template.id,
      })
      .returning();
    assert.equal(meeting.summaryLanguage, "match");
    assert.equal(meeting.privateNotes, "Private guidance");

    const tokenHash = crypto.randomUUID();
    const [share] = await db
      .insert(schema.meetingShares)
      .values({ meetingId: meeting.id, tokenHash })
      .returning();
    assert.equal(share.includeTranscript, false);
    assert.equal(share.revokedAt, null);
    assert.equal(share.expiresAt, null);
    assert.ok(share.createdAt);
    await assert.rejects(
      db.insert(schema.meetingShares).values({ meetingId: meeting.id, tokenHash }),
      isUniqueViolation,
    );

    await db.delete(schema.summaryTemplates).where(eq(schema.summaryTemplates.id, template.id));
    const resetMeeting = await db.query.meetings.findFirst({
      where: eq(schema.meetings.id, meeting.id),
    });
    assert.equal(resetMeeting?.summaryTemplateId, null);
    assert.equal(resetMeeting?.privateNotes, "Private guidance");
  } finally {
    await cleanupUser(owner.id);
    await cleanupUser(otherUser.id);
  }
});

test("hard meeting deletion purges private notes and shares but preserves reusable templates", { skip: skipDb }, async () => {
  enableFakeServices();
  const user = await createUser("hard-delete");
  let meetingId: string | null = null;

  try {
    const [template] = await db
      .insert(schema.summaryTemplates)
      .values({ userId: user.id, name: "Reusable", headings: ["Summary"] })
      .returning();
    const [meeting] = await db
      .insert(schema.meetings)
      .values({
        userId: user.id,
        title: "Delete private data",
        privateNotes: "Never retain this note",
        summaryTemplateId: template.id,
        summaryLanguage: "fr",
      })
      .returning();
    meetingId = meeting.id;
    await db.insert(schema.meetingShares).values({
      meetingId,
      tokenHash: crypto.randomUUID(),
      includeTranscript: true,
      expiresAt: new Date("2030-01-01T00:00:00Z"),
    });

    const audioR2Key = `users/${user.id}/meetings/${meetingId}/audio.mp3`;
    await fakeStorage().put(audioR2Key, Buffer.from("test audio"), "audio/mpeg");
    await hardDeleteMeeting({ meetingId, userId: user.id, audioR2Key });

    assert.equal(await db.query.meetings.findFirst({ where: eq(schema.meetings.id, meetingId) }), undefined);
    assert.deepEqual(
      await db.query.meetingShares.findMany({ where: eq(schema.meetingShares.meetingId, meetingId) }),
      [],
    );
    assert.ok(await db.query.summaryTemplates.findFirst({ where: eq(schema.summaryTemplates.id, template.id) }));
    assert.equal(fakeStorage().has(audioR2Key), false);
    meetingId = null;
  } finally {
    if (meetingId) {
      await db.delete(schema.meetingShares).where(eq(schema.meetingShares.meetingId, meetingId));
      await db.delete(schema.meetings).where(eq(schema.meetings.id, meetingId));
    }
    await cleanupUser(user.id);
  }
});

test("storage failure leaves private notes, shares, and templates retryable", { skip: skipDb }, async () => {
  enableFakeServices();
  const user = await createUser("storage-retry");

  try {
    const [template] = await db
      .insert(schema.summaryTemplates)
      .values({ userId: user.id, name: "Retry template", headings: [] })
      .returning();
    const [meeting] = await db
      .insert(schema.meetings)
      .values({
        userId: user.id,
        title: "Retry deletion",
        privateNotes: "Keep until storage is gone",
        summaryTemplateId: template.id,
      })
      .returning();
    await db.insert(schema.meetingShares).values({
      meetingId: meeting.id,
      tokenHash: crypto.randomUUID(),
    });
    const audioR2Key = `users/${user.id}/meetings/${meeting.id}/audio.mp3`;
    await fakeStorage().put(audioR2Key, Buffer.from("test audio"), "audio/mpeg");
    fakeStorage().delete = async () => {
      throw new Error("storage unavailable");
    };

    await assert.rejects(
      hardDeleteMeeting({ meetingId: meeting.id, userId: user.id, audioR2Key }),
      MeetingStorageDeletionError,
    );
    const retained = await db.query.meetings.findFirst({ where: eq(schema.meetings.id, meeting.id) });
    assert.equal(retained?.privateNotes, "Keep until storage is gone");
    assert.equal(
      (await db.query.meetingShares.findMany({ where: eq(schema.meetingShares.meetingId, meeting.id) })).length,
      1,
    );
    assert.ok(await db.query.summaryTemplates.findFirst({ where: eq(schema.summaryTemplates.id, template.id) }));
    assert.equal(fakeStorage().has(audioR2Key), true);
  } finally {
    await cleanupUser(user.id);
  }
});

test("ordered account purge removes all meetings, shares, private notes, and templates", { skip: skipDb }, async () => {
  const user = await createUser("account-purge");

  try {
    await db.insert(schema.summaryTemplates).values([
      { userId: user.id, name: "First template", headings: ["One"] },
      { userId: user.id, name: "Second template", headings: ["Two"] },
    ]);
    for (const title of ["First meeting", "Second meeting"]) {
      const [meeting] = await db
        .insert(schema.meetings)
        .values({ userId: user.id, title, privateNotes: `${title} private note` })
        .returning();
      await db.insert(schema.meetingShares).values({
        meetingId: meeting.id,
        tokenHash: crypto.randomUUID(),
      });
    }

    const allMeetings = await db.query.meetings.findMany({
      where: eq(schema.meetings.userId, user.id),
    });
    assert.equal(allMeetings.length, 2);
    assert.ok(allMeetings.every((meeting) => meeting.privateNotes));

    for (const meeting of allMeetings) {
      await db.delete(schema.meetingShares).where(eq(schema.meetingShares.meetingId, meeting.id));
      await db.delete(schema.meetings).where(eq(schema.meetings.id, meeting.id));
    }
    await db.delete(schema.summaryTemplates).where(eq(schema.summaryTemplates.userId, user.id));
    await db.delete(schema.users).where(eq(schema.users.id, user.id));

    assert.deepEqual(await db.query.meetings.findMany({ where: eq(schema.meetings.userId, user.id) }), []);
    assert.deepEqual(await db.query.summaryTemplates.findMany({ where: eq(schema.summaryTemplates.userId, user.id) }), []);
    assert.equal(await db.query.users.findFirst({ where: eq(schema.users.id, user.id) }), undefined);
    for (const meeting of allMeetings) {
      assert.deepEqual(
        await db.query.meetingShares.findMany({ where: eq(schema.meetingShares.meetingId, meeting.id) }),
        [],
      );
    }
  } finally {
    await cleanupUser(user.id);
  }
});
