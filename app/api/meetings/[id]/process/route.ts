// ─── POST /api/meetings/[id]/process — trigger processing of next pending job ─

import { NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { processNextJob } from "@/lib/services/pipeline";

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

  // Check if there's a pending job; if not, check if all are done
  const pendingJob = await db.query.processingJobs.findFirst({
    where: and(
      eq(schema.processingJobs.meetingId, id),
      eq(schema.processingJobs.status, "pending"),
    ),
  });

  if (!pendingJob) {
    const failedJobs = await db.query.processingJobs.findMany({
      where: and(
        eq(schema.processingJobs.meetingId, id),
        eq(schema.processingJobs.status, "failed"),
      ),
    });

    if (failedJobs.length > 0) {
      return NextResponse.json({
        ok: false,
        error: "Processing has failed. Use retry to requeue.",
        status: "failed",
      });
    }

    // All jobs done — mark meeting as completed
    await db
      .update(schema.meetings)
      .set({ status: "completed", updatedAt: new Date() })
      .where(eq(schema.meetings.id, id));

    return NextResponse.json({
      ok: true,
      status: "completed",
    });
  }

  const result = await processNextJob(id);

  if (!result) {
    return NextResponse.json({
      ok: true,
      status: meeting.status,
    });
  }

  // Chain: after transcription, create summary + action_items jobs
  if (result.jobType === "transcription" && result.status === "completed") {
    await db.insert(schema.processingJobs).values({
      meetingId: id,
      jobType: "summary",
      status: "pending",
    });
    await db.insert(schema.processingJobs).values({
      meetingId: id,
      jobType: "action_items",
      status: "pending",
    });
  }

  // If summary done, mark meeting completed
  if (result.jobType === "action_items" && result.status === "completed") {
    await db
      .update(schema.meetings)
      .set({ status: "completed", updatedAt: new Date() })
      .where(eq(schema.meetings.id, id));
  }

  return NextResponse.json({
    ok: true,
    job: result,
    meetingStatus: meeting.status,
  });
}
