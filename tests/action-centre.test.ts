// ─── Global action centre — query validation and database integration ───────
// Run with a migrated local database:
// DATABASE_URL=postgresql://amet:amet@127.0.0.1:5432/amet npx tsx --test tests/action-centre.test.ts

import test from "node:test";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { skipDb } from "./db-env.ts";
import { db, schema } from "../db/index.ts";
import {
  ACTION_PAGE_SIZE,
  listActionCentre,
  parseActionCentreQuery,
} from "../lib/action-centre.ts";

const trackedUsers = new Set<string>();
const trackedMeetings = new Set<string>();

test.after(async () => {
  for (const meetingId of trackedMeetings) {
    await db.delete(schema.actionItems).where(eq(schema.actionItems.meetingId, meetingId));
    await db.delete(schema.transcriptSegments).where(eq(schema.transcriptSegments.meetingId, meetingId));
    await db.delete(schema.meetings).where(eq(schema.meetings.id, meetingId));
  }
  for (const userId of trackedUsers) {
    await db.delete(schema.users).where(eq(schema.users.id, userId));
  }
  await db.$client.end();
});

test("action query parsing defaults to open and validates bounded filters", () => {
  assert.deepEqual(parseActionCentreQuery(new URLSearchParams()), {
    ok: true,
    filters: { status: "open", owner: null, meetingId: null, q: null, page: 1 },
  });

  const meetingId = crypto.randomUUID();
  assert.deepEqual(
    parseActionCentreQuery(new URLSearchParams({ status: "done", owner: " Ada ", q: " launch ", meetingId, page: "2" })),
    { ok: true, filters: { status: "done", owner: "Ada", meetingId, q: "launch", page: 2 } },
  );

  for (const params of [
    new URLSearchParams({ status: "all" }),
    new URLSearchParams({ page: "0" }),
    new URLSearchParams({ page: "1.5" }),
    new URLSearchParams({ meetingId: "not-a-uuid" }),
    new URLSearchParams({ q: "x".repeat(201) }),
    new URLSearchParams({ owner: "x".repeat(201) }),
  ]) {
    assert.equal(parseActionCentreQuery(params).ok, false);
  }
});

test("action centre isolates users and deleted meetings and returns receipt ids", { skip: skipDb }, async () => {
  const owner = await createUser();
  const other = await createUser();
  const visible = await createMeeting(owner.id, "Visible planning");
  const deleted = await createMeeting(owner.id, "Deleted planning", true);
  const privateMeeting = await createMeeting(other.id, "Private planning");
  const segmentId = await createSegment(visible, "Publish the launch checklist.");
  const [visibleAction] = await db.insert(schema.actionItems).values({
    meetingId: visible,
    description: "Publish the launch checklist",
    ownerHint: "Ada",
    segmentId,
  }).returning();
  await db.insert(schema.actionItems).values([
    { meetingId: deleted, description: "Deleted task", ownerHint: "Ada" },
    { meetingId: privateMeeting, description: "Secret task", ownerHint: "Ada" },
  ]);

  const result = await listActionCentre(owner.id, filters());
  assert.equal(result.actions.length, 1);
  assert.equal(result.actions[0].id, visibleAction.id);
  assert.equal(result.actions[0].meetingId, visible);
  assert.equal(result.actions[0].segmentId, segmentId);
  assert.equal(result.counts.open, 1);
  assert.deepEqual(result.owners, ["Ada"]);

  const otherResult = await listActionCentre(other.id, filters());
  assert.equal(otherResult.actions.length, 1);
  assert.equal(otherResult.actions[0].description, "Secret task");
  assert.equal(otherResult.actions.some((action) => action.meetingId === visible), false);
});

test("status, exact owner, meeting and literal text filters compose with tab counts", { skip: skipDb }, async () => {
  const user = await createUser();
  const first = await createMeeting(user.id, "Launch review");
  const second = await createMeeting(user.id, "Event planning");
  await db.insert(schema.actionItems).values([
    { meetingId: first, description: "Publish 100% report", ownerHint: "Ada" },
    { meetingId: first, description: "Archive notes", ownerHint: "Ada", done: true },
    { meetingId: second, description: "Prepare_launch checklist", ownerHint: "ada" },
    { meetingId: second, description: "Book venue", ownerHint: null },
  ]);

  const ada = await listActionCentre(user.id, filters({ owner: "Ada" }));
  assert.deepEqual(ada.actions.map((action) => action.description), ["Publish 100% report"]);
  assert.deepEqual(ada.counts, { open: 1, done: 1 });

  const lowerCaseOwner = await listActionCentre(user.id, filters({ owner: "ada" }));
  assert.deepEqual(lowerCaseOwner.actions.map((action) => action.description), ["Prepare_launch checklist"]);

  const completed = await listActionCentre(user.id, filters({ status: "done", owner: "Ada" }));
  assert.deepEqual(completed.actions.map((action) => action.description), ["Archive notes"]);

  const meeting = await listActionCentre(user.id, filters({ meetingId: second }));
  assert.equal(meeting.actions.length, 2);
  assert.ok(meeting.actions.every((action) => action.meetingId === second));

  const literalPercent = await listActionCentre(user.id, filters({ q: "100%" }));
  assert.deepEqual(literalPercent.actions.map((action) => action.description), ["Publish 100% report"]);

  const literalUnderscore = await listActionCentre(user.id, filters({ q: "Prepare_launch" }));
  assert.deepEqual(literalUnderscore.actions.map((action) => action.description), ["Prepare_launch checklist"]);

  const meetingTitle = await listActionCentre(user.id, filters({ q: "event" }));
  assert.equal(meetingTitle.actions.length, 2);
  assert.ok(meetingTitle.actions.every((action) => action.meetingId === second));
});

test("pagination is bounded, stable and clamps pages after the result set shrinks", { skip: skipDb }, async () => {
  const user = await createUser();
  const meeting = await createMeeting(user.id, "Long planning session");
  const createdAt = new Date("2026-12-01T12:00:00Z");
  await db.insert(schema.actionItems).values(
    Array.from({ length: ACTION_PAGE_SIZE + 5 }, (_, index) => ({
      meetingId: meeting,
      description: `Action ${index}`,
      createdAt: new Date(createdAt.getTime() + index * 1000),
    })),
  );

  const first = await listActionCentre(user.id, filters());
  const second = await listActionCentre(user.id, filters({ page: 2 }));
  const clamped = await listActionCentre(user.id, filters({ page: 99 }));

  assert.equal(first.actions.length, ACTION_PAGE_SIZE);
  assert.equal(second.actions.length, 5);
  assert.equal(first.pagination.total, ACTION_PAGE_SIZE + 5);
  assert.equal(first.pagination.totalPages, 2);
  assert.equal(first.pagination.hasNextPage, true);
  assert.equal(second.pagination.hasPreviousPage, true);
  assert.equal(second.pagination.hasNextPage, false);
  assert.equal(clamped.pagination.page, 2);
  assert.deepEqual(clamped.actions.map((action) => action.id), second.actions.map((action) => action.id));
  assert.equal(new Set([...first.actions, ...second.actions].map((action) => action.id)).size, ACTION_PAGE_SIZE + 5);
  assert.equal(first.actions[0].description, "Action 0");
  assert.equal(second.actions.at(-1)?.description, `Action ${ACTION_PAGE_SIZE + 4}`);
});

test("edited and completed actions are reflected by subsequent open and done queries", { skip: skipDb }, async () => {
  const user = await createUser();
  const meeting = await createMeeting(user.id, "Follow-up");
  const [action] = await db.insert(schema.actionItems).values({
    meetingId: meeting,
    description: "Send draft",
    ownerHint: null,
  }).returning();

  await db.update(schema.actionItems).set({
    description: "Send final proposal",
    ownerHint: "Lin",
    done: true,
    updatedAt: new Date(),
  }).where(eq(schema.actionItems.id, action.id));

  const open = await listActionCentre(user.id, filters());
  const done = await listActionCentre(user.id, filters({ status: "done" }));
  assert.equal(open.actions.length, 0);
  assert.deepEqual(open.counts, { open: 0, done: 1 });
  assert.equal(done.actions.length, 1);
  assert.equal(done.actions[0].description, "Send final proposal");
  assert.equal(done.actions[0].ownerHint, "Lin");
  assert.equal(done.actions[0].done, true);
});

function filters(overrides: Partial<Parameters<typeof listActionCentre>[1]> = {}) {
  return { status: "open" as const, owner: null, meetingId: null, q: null, page: 1, ...overrides };
}

async function createUser() {
  const id = crypto.randomUUID();
  const [user] = await db.insert(schema.users).values({
    id,
    clerkId: `clerk-actions-${id}`,
    email: `actions-${id}@test.example.com`,
    name: "Action Test User",
  }).returning();
  trackedUsers.add(user.id);
  return user;
}

async function createMeeting(userId: string, title: string, deleted = false) {
  const id = crypto.randomUUID();
  await db.insert(schema.meetings).values({
    id,
    userId,
    title,
    sourceType: "paste",
    status: "completed",
    deletedAt: deleted ? new Date() : null,
  });
  trackedMeetings.add(id);
  return id;
}

async function createSegment(meetingId: string, text: string) {
  const [segment] = await db.insert(schema.transcriptSegments).values({
    meetingId,
    segmentIndex: 0,
    startTimeSeconds: 12,
    endTimeSeconds: 18,
    text,
  }).returning();
  return segment.id;
}
