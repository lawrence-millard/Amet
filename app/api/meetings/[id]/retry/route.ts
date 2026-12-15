// ─── POST /api/meetings/[id]/retry — retry failed processing jobs ───────────

import { NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { dbId } = await requireUser();
  const { id } = await params;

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

  // Reset failed jobs to pending
  await db
    .update(schema.processingJobs)
    .set({
      status: "pending",
      lastError: null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(schema.processingJobs.meetingId, id),
        eq(schema.processingJobs.status, "failed"),
      ),
    );

  // Also reset meeting status if it was failed
  if (meeting.status === "failed") {
    await db
      .update(schema.meetings)
      .set({ status: "processing", updatedAt: new Date() })
      .where(eq(schema.meetings.id, id));
  }

  return NextResponse.json({
    ok: true,
    message: "Failed jobs have been queued for retry.",
  });
}
