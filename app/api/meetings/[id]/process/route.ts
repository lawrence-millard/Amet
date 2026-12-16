// ─── POST /api/meetings/[id]/process — trigger processing of next pending job ─

import { NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { advanceMeetingProcessing } from "@/lib/services/pipeline";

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

  const outcome = await advanceMeetingProcessing(meeting);

  if (outcome.kind === "awaiting_upload") {
    return NextResponse.json(
      {
        ok: false,
        error: "Commit the audio upload before starting processing.",
        status: outcome.status,
      },
      { status: 409 },
    );
  }

  if (outcome.kind === "failed") {
    return NextResponse.json({
      ok: false,
      error: "Processing has failed. Use retry to requeue.",
      status: outcome.status,
    });
  }

  if (outcome.kind === "processed") {
    return NextResponse.json({
      ok: true,
      job: outcome.job,
      meetingStatus: outcome.status,
    });
  }

  return NextResponse.json({
    ok: true,
    status: outcome.status,
  });
}
