// ─── POST /api/meetings/:id/commit — commit an upload and start processing ──
//
// Called after the browser completes its PUT to the presigned upload URL.
// Verifies the object exists in storage and is within the size limit before
// enqueuing the transcription job.

import { NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { storage } from "@/lib/services";
import { groqMaxFileBytes } from "@/lib/services/transcription.groq";
import { clearBudget, startBudget } from "@/lib/services/budget";
import { runJobForMeeting } from "@/lib/services/jobs";

export const runtime = "nodejs";
export const maxDuration = 60;

class RaceError extends Error {
  constructor() {
    super("Race");
    this.name = "RaceError";
  }
}

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { dbId } = await requireUser();
  const { id } = await params;

  // Scope to this user
  const meeting = await db.query.meetings.findFirst({
    where: and(
      eq(schema.meetings.id, id),
      eq(schema.meetings.userId, dbId),
      isNull(schema.meetings.deletedAt),
    ),
  });

  if (!meeting) {
    return NextResponse.json(
      { ok: false, error: "Meeting not found." },
      { status: 404 },
    );
  }

  if (meeting.status !== "awaiting_upload") {
    return NextResponse.json(
      { ok: false, error: `Meeting is already in status '${meeting.status}'.` },
      { status: 409 },
    );
  }

  if (meeting.sourceType !== "upload" || !meeting.audioR2Key) {
    return NextResponse.json(
      { ok: false, error: "This meeting does not have an upload to commit." },
      { status: 400 },
    );
  }

  // Verify the object exists in storage
  const meta = await storage().head(meeting.audioR2Key);
  if (!meta) {
    return NextResponse.json(
      { ok: false, error: "Audio file has not been uploaded yet." },
      { status: 400 },
    );
  }

  // Verify size against the per-request transcription limit. A larger file can
  // never transcribe, so it must not be committed into a doomed job — the
  // caller gets the re-encode path instead of a failed meeting later.
  if (meta.contentLength > groqMaxFileBytes()) {
    const limitMb = Math.round(groqMaxFileBytes() / (1024 * 1024));
    return NextResponse.json(
      {
        ok: false,
        error:
          `Audio file is ${(meta.contentLength / (1024 * 1024)).toFixed(1)} MB — ` +
          `over the ${limitMb} MB per-request transcription limit. ` +
          `Re-encode to a smaller mono file (for example: ffmpeg -i input.m4a -ac 1 -b:a 64k output.mp3) ` +
          `or split the recording into parts, then upload again.`,
      },
      { status: 400 },
    );
  }

  // Atomically transition from awaiting_upload to uploaded and enqueue
  // the transcription job in one transaction. If either step fails, the
  // meeting stays in awaiting_upload and the caller can retry.
  let jobCreated = false;
  try {
    await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(schema.meetings)
        .set({
          status: "uploaded",
          audioSizeBytes: meta.contentLength,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(schema.meetings.id, id),
            eq(schema.meetings.status, "awaiting_upload"),
          ),
        )
        .returning({ id: schema.meetings.id });

      if (!updated) {
        // Another commit won the race
        throw new RaceError();
      }

      await tx.insert(schema.processingJobs).values({
        meetingId: id,
        jobType: "transcription",
        status: "pending",
      });

      jobCreated = true;
    });
  } catch (err) {
    if (err instanceof RaceError) {
      const current = await db.query.meetings.findFirst({
        where: eq(schema.meetings.id, id),
      });
      return NextResponse.json(
        { ok: false, error: `Meeting is already in status '${current?.status ?? "unknown"}'.` },
        { status: 409 },
      );
    }
    throw err;
  }

  if (!jobCreated) {
    return NextResponse.json(
      { ok: false, error: "Failed to commit upload. Please try again." },
      { status: 500 },
    );
  }

  // Optional fallback for platforms without a frequent cron: run one job for
  // this meeting before answering. Bounded by the function duration; whatever is
  // left waits for the next drain, and a stalled run is reclaimed by the claim.
  let inline: { jobType: string; status: string } | null = null;
  if (process.env.INLINE_FIRST_JOB === "true") {
    // 45 s of the 60 s limit: the Groq request shrinks to what is left, so the
    // outcome is always persisted.
    startBudget(45_000);
    try {
      const run = await runJobForMeeting(id);
      if (run) inline = { jobType: run.jobType, status: run.status };
    } catch (error) {
      console.error(
        "[commit] inline processing failed:",
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      clearBudget();
    }
  }

  return NextResponse.json({
    ok: true,
    meeting: {
      id: meeting.id,
      title: meeting.title,
      status: "uploaded",
    },
    inline,
  });
}
