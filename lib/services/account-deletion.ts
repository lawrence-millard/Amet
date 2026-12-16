import { and, asc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { storage } from "./index";

export class AccountStorageDeletionError extends Error {
  readonly failedCount: number;

  constructor(failedCount: number) {
    super(`${failedCount} recording(s) could not be deleted`);
    this.name = "AccountStorageDeletionError";
    this.failedCount = failedCount;
  }
}

/** Permanently erase an account while excluding concurrent meeting writers. */
export async function hardDeleteAccount(userId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [user] = await tx
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.id, userId))
      .for("update");
    if (!user) return;

    const ownedMeetings = await tx
      .select({
        id: schema.meetings.id,
        audioR2Key: schema.meetings.audioR2Key,
      })
      .from(schema.meetings)
      .where(eq(schema.meetings.userId, userId))
      .orderBy(asc(schema.meetings.id))
      .for("update");

    let failedCount = 0;
    for (const meeting of ownedMeetings) {
      if (!meeting.audioR2Key) continue;
      try {
        await storage().delete(meeting.audioR2Key);
      } catch {
        failedCount += 1;
      }
    }
    if (failedCount > 0) {
      throw new AccountStorageDeletionError(failedCount);
    }

    const meetingIds = ownedMeetings.map((meeting) => meeting.id);
    if (meetingIds.length > 0) {
      await tx
        .update(schema.processingJobs)
        .set({
          status: "cancelled",
          lastError: "Account deleted",
          completedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(
          and(
            inArray(schema.processingJobs.meetingId, meetingIds),
            inArray(schema.processingJobs.status, ["pending", "running"]),
          ),
        );

      await tx.delete(schema.meetingShares).where(inArray(schema.meetingShares.meetingId, meetingIds));
      await tx.delete(schema.qaEntries).where(inArray(schema.qaEntries.meetingId, meetingIds));
      await tx.delete(schema.actionItems).where(inArray(schema.actionItems.meetingId, meetingIds));
      await tx.delete(schema.summaries).where(inArray(schema.summaries.meetingId, meetingIds));
      await tx.delete(schema.transcriptSegments).where(inArray(schema.transcriptSegments.meetingId, meetingIds));
      await tx.delete(schema.processingJobs).where(inArray(schema.processingJobs.meetingId, meetingIds));
      await tx.delete(schema.meetings).where(eq(schema.meetings.userId, userId));
    }

    await tx.delete(schema.summaryTemplates).where(eq(schema.summaryTemplates.userId, userId));
    await tx.delete(schema.users).where(eq(schema.users.id, userId));
  });
}
