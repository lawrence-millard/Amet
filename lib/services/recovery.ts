// ─── Meeting recovery — retry failed jobs, reissue upload links ─────────────
//
// Shared by the API routes so the recoverable-meeting behaviour stays
// testable without Clerk: a failed meeting retries with a full attempt
// budget, and an upload that never finished gets a fresh presigned URL for
// the same meeting instead of an orphan.

import { eq, and, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { storage } from "./index";

export type RecoveryOutcome =
  | { ok: true; uploadUrl: string; contentType: string }
  | { ok: false; status: number; error: string };

export interface RetryOutcome {
  ok: boolean;
  status: number;
  error?: string;
  retried: number;
}

const EXT_CONTENT_TYPES: Record<string, string> = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
  webm: "audio/webm",
  ogg: "audio/ogg",
  flac: "audio/flac",
};

/**
 * Reset the meeting's failed jobs to pending with a fresh attempt budget and
 * move the meeting back to processing. The recording is never touched, so a
 * failed meeting stays recoverable until the user deletes it.
 */
export async function retryFailedJobs(
  meetingId: string,
  dbId: string,
): Promise<RetryOutcome> {
  const meeting = await db.query.meetings.findFirst({
    where: and(
      eq(schema.meetings.id, meetingId),
      eq(schema.meetings.userId, dbId),
      isNull(schema.meetings.deletedAt),
    ),
  });

  if (!meeting) {
    return { ok: false, status: 404, error: "Meeting not found.", retried: 0 };
  }

  const retried = await db
    .update(schema.processingJobs)
    .set({
      status: "pending",
      attempt: 1,
      lastError: null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(schema.processingJobs.meetingId, meetingId),
        eq(schema.processingJobs.status, "failed"),
      ),
    )
    .returning({ id: schema.processingJobs.id });

  if (meeting.status === "failed") {
    await db
      .update(schema.meetings)
      .set({ status: "processing", updatedAt: new Date() })
      .where(eq(schema.meetings.id, meetingId));
  }

  return { ok: true, status: 200, retried: retried.length };
}

/**
 * Reissue a presigned upload URL for a meeting whose audio PUT failed or was
 * blocked. Only a meeting still in 'awaiting_upload' qualifies: anything else
 * means the audio is already up.
 */
export async function freshUploadUrl(
  meetingId: string,
  dbId: string,
): Promise<RecoveryOutcome> {
  const meeting = await db.query.meetings.findFirst({
    where: and(
      eq(schema.meetings.id, meetingId),
      eq(schema.meetings.userId, dbId),
      isNull(schema.meetings.deletedAt),
    ),
  });

  if (!meeting) {
    return { ok: false, status: 404, error: "Meeting not found." };
  }

  if (meeting.sourceType !== "upload" || !meeting.audioR2Key) {
    return {
      ok: false,
      status: 400,
      error: "This meeting has no audio to upload.",
    };
  }

  if (meeting.status !== "awaiting_upload") {
    return {
      ok: false,
      status: 409,
      error: `Meeting is already in status '${meeting.status}' — the audio is uploaded.`,
    };
  }

  const contentType =
    (meeting.audioFormat && EXT_CONTENT_TYPES[meeting.audioFormat]) ||
    "application/octet-stream";

  const uploadUrl = await storage().presignedUploadUrl(
    meeting.audioR2Key,
    contentType,
  );

  return { ok: true, uploadUrl, contentType };
}
