// ─── GET /api/meetings/[id] — get one meeting; DELETE — permanent delete ────
// ─── PATCH — apply title/language edits while still awaiting upload ─────────

import { NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { updateUploadMetadata } from "@/lib/services/recovery";
import {
  hardDeleteMeeting,
  MeetingStorageDeletionError,
} from "@/lib/services/meeting-deletion";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { dbId } = await requireUser();
  const { id } = await params;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400 },
    );
  }

  const metadata: { title?: string; language?: string } = {};
  if (typeof body.title === "string") metadata.title = body.title;
  if (typeof body.language === "string") metadata.language = body.language;

  const outcome = await updateUploadMetadata(id, dbId, metadata);
  if (!outcome.ok) {
    return NextResponse.json(
      { ok: false, error: outcome.error },
      { status: outcome.status },
    );
  }

  return NextResponse.json({ ok: true });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { dbId } = await requireUser();
  const { id } = await params;

  // Scope to this user; 404 on missing or other user's meeting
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

  // Fetch related data in parallel
  const [jobs, segments, summary, actions, summaryTemplate] = await Promise.all([
    db.query.processingJobs.findMany({
      where: eq(schema.processingJobs.meetingId, id),
      orderBy: (j, { asc }) => asc(j.createdAt),
    }),
    db.query.transcriptSegments.findMany({
      where: eq(schema.transcriptSegments.meetingId, id),
      orderBy: (s, { asc }) => asc(s.segmentIndex),
    }),
    db.query.summaries.findFirst({
      where: eq(schema.summaries.meetingId, id),
    }),
    db.query.actionItems.findMany({
      where: eq(schema.actionItems.meetingId, id),
      orderBy: (a, { asc }) => asc(a.createdAt),
    }),
    meeting.summaryTemplateId
      ? db.query.summaryTemplates.findFirst({
          where: and(
            eq(schema.summaryTemplates.id, meeting.summaryTemplateId),
            eq(schema.summaryTemplates.userId, dbId),
          ),
        })
      : Promise.resolve(null),
  ]);

  return NextResponse.json({
    meeting: {
      id: meeting.id,
      title: meeting.title,
      sourceType: meeting.sourceType,
      audioFormat: meeting.audioFormat,
      audioDurationSeconds: meeting.audioDurationSeconds,
      language: meeting.language,
      privateNotes: meeting.privateNotes,
      summaryTemplateId: meeting.summaryTemplateId,
      summaryTemplateName: summaryTemplate?.name ?? null,
      summaryLanguage: meeting.summaryLanguage,
      status: meeting.status,
      createdAt: meeting.createdAt,
    },
    jobs: jobs.map((j) => ({
      id: j.id,
      jobType: j.jobType,
      status: j.status,
      attempt: j.attempt,
      maxAttempts: j.maxAttempts,
      lastError: j.lastError,
      startedAt: j.startedAt,
      completedAt: j.completedAt,
    })),
    transcript: segments.map((s) => ({
      id: s.id,
      segmentIndex: s.segmentIndex,
      speakerLabel: s.speakerLabel,
      startTimeSeconds: s.startTimeSeconds,
      endTimeSeconds: s.endTimeSeconds,
      text: s.text,
    })),
    summary: summary
      ? {
          headings: summary.headings,
          rawText: summary.rawText,
          generatedAt: summary.generatedAt,
        }
      : null,
    actions: actions.map((a) => ({
      id: a.id,
      description: a.description,
      ownerHint: a.ownerHint,
      done: a.done,
      segmentId: a.segmentId,
    })),
  });
}

// ─── DELETE /api/meetings/:id — permanently delete a meeting ────────────────

export async function DELETE(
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

  try {
    await hardDeleteMeeting({
      meetingId: id,
      userId: dbId,
      audioR2Key: meeting.audioR2Key,
    });
  } catch (error) {
    if (error instanceof MeetingStorageDeletionError) {
      return NextResponse.json(
        {
          ok: false,
          error: "Could not delete the recording. Meeting data has not been purged; please try again.",
        },
        { status: 502 },
      );
    }
    throw error;
  }

  return NextResponse.json({ ok: true });
}
