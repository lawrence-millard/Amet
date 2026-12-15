// ─── GET/PATCH /api/meetings/[id]/transcript — read/edit transcript segments ─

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

  const segments = await db.query.transcriptSegments.findMany({
    where: eq(schema.transcriptSegments.meetingId, id),
    orderBy: (s, { asc }) => asc(s.segmentIndex),
  });

  return NextResponse.json({
    segments: segments.map((s) => ({
      id: s.id,
      segmentIndex: s.segmentIndex,
      speakerLabel: s.speakerLabel,
      startTimeSeconds: s.startTimeSeconds,
      endTimeSeconds: s.endTimeSeconds,
      text: s.text,
    })),
  });
}

export async function PATCH(
  request: Request,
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

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400 },
    );
  }

  const segmentId =
    typeof body.segmentId === "string" ? body.segmentId : null;
  const text = typeof body.text === "string" ? body.text.trim() : null;

  if (!segmentId || !text) {
    return NextResponse.json(
      { ok: false, error: "segmentId and text are required." },
      { status: 400 },
    );
  }

  const segment = await db.query.transcriptSegments.findFirst({
    where: and(
      eq(schema.transcriptSegments.id, segmentId),
      eq(schema.transcriptSegments.meetingId, id),
    ),
  });

  if (!segment) {
    return NextResponse.json(
      { ok: false, error: "Segment not found." },
      { status: 404 },
    );
  }

  await db
    .update(schema.transcriptSegments)
    .set({ text })
    .where(eq(schema.transcriptSegments.id, segmentId));

  return NextResponse.json({
    ok: true,
    segment: { ...segment, text },
  });
}
