// ─── GET /api/meetings/[id]/status — poll processing job statuses ────────────

import { NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";

export async function GET(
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

  const jobs = await db.query.processingJobs.findMany({
    where: eq(schema.processingJobs.meetingId, id),
    orderBy: (j, { asc }) => asc(j.createdAt),
  });

  return NextResponse.json({
    meetingStatus: meeting.status,
    jobs: jobs.map((j) => ({
      id: j.id,
      jobType: j.jobType,
      status: j.status,
      attempt: j.attempt,
      maxAttempts: j.maxAttempts,
      lastError: j.lastError,
    })),
  });
}
