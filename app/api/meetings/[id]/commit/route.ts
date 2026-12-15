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

const MAX_SIZE_BYTES = 120 * 1024 * 1024; // 120 MB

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

  // Verify size is within the limit
  if (meta.contentLength > MAX_SIZE_BYTES) {
    return NextResponse.json(
      { ok: false, error: `Audio file exceeds the ${MAX_SIZE_BYTES / 1024 / 1024} MB limit.` },
      { status: 400 },
    );
  }

  // Atomically transition from awaiting_upload to uploaded.
  // The conditional WHERE ensures only one concurrent commit succeeds.
  const [updated] = await db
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
    // Another commit won the race, or status already changed
    const current = await db.query.meetings.findFirst({
      where: eq(schema.meetings.id, id),
    });
    return NextResponse.json(
      { ok: false, error: `Meeting is already in status '${current?.status ?? "unknown"}'.` },
      { status: 409 },
    );
  }

  // Enqueue the transcription job
  await db.insert(schema.processingJobs).values({
    meetingId: id,
    jobType: "transcription",
    status: "pending",
  });

  return NextResponse.json({
    ok: true,
    meeting: {
      id: meeting.id,
      title: meeting.title,
      status: "uploaded",
    },
  });
}
