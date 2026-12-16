import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { storage } from "./index";

export class MeetingStorageDeletionError extends Error {
  constructor() {
    super("Meeting recording could not be deleted");
    this.name = "MeetingStorageDeletionError";
  }
}

const cancellation = {
  status: "cancelled",
  lastError: "Meeting deleted",
};

/** Permanently erase one meeting without leaving an unreferenced R2 object. */
export async function hardDeleteMeeting({
  meetingId,
  userId,
  audioR2Key,
}: {
  meetingId: string;
  userId: string;
  audioR2Key: string | null;
}): Promise<void> {
  if (audioR2Key) {
    try {
      await storage().delete(audioR2Key);
    } catch {
      throw new MeetingStorageDeletionError();
    }
  }

  await db.transaction(async (tx) => {
    // Foreign-key checks take a key-share lock on this row, so holding the
    // update lock prevents a late Q&A insert from rolling back the purge.
    const [locked] = await tx
      .select({ id: schema.meetings.id })
      .from(schema.meetings)
      .where(and(eq(schema.meetings.id, meetingId), eq(schema.meetings.userId, userId)))
      .for("update");
    if (!locked) throw new Error("Meeting not found during deletion");

    await tx
      .update(schema.processingJobs)
      .set({ ...cancellation, completedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(schema.processingJobs.meetingId, meetingId),
          inArray(schema.processingJobs.status, ["pending", "running"]),
        ),
      );

    await tx.delete(schema.meetingShares).where(eq(schema.meetingShares.meetingId, meetingId));
    await tx.delete(schema.qaEntries).where(eq(schema.qaEntries.meetingId, meetingId));
    await tx.delete(schema.actionItems).where(eq(schema.actionItems.meetingId, meetingId));
    await tx.delete(schema.summaries).where(eq(schema.summaries.meetingId, meetingId));
    await tx.delete(schema.transcriptSegments).where(eq(schema.transcriptSegments.meetingId, meetingId));
    await tx.delete(schema.processingJobs).where(eq(schema.processingJobs.meetingId, meetingId));
    await tx
      .delete(schema.meetings)
      .where(and(eq(schema.meetings.id, meetingId), eq(schema.meetings.userId, userId)));
  });
}
