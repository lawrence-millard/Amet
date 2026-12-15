// ─── PATCH /api/meetings/[id]/summary — update summary headings ──────────────

import { NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { checkUserRateLimit } from "@/lib/api-rate-limit";
import { parseCustomHeadings } from "@/lib/validation";
import { ai } from "@/lib/services";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { dbId } = await requireUser();
  const { id } = await params;

  const limited = checkUserRateLimit(dbId, "summary");
  if (limited) return limited;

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

  const parsedHeadings = parseCustomHeadings(body.headings);
  if (!parsedHeadings.ok) {
    return NextResponse.json(
      { ok: false, error: parsedHeadings.error },
      { status: 400 },
    );
  }
  const customHeadings = parsedHeadings.headings;

  // Get transcript
  const segments = await db.query.transcriptSegments.findMany({
    where: eq(schema.transcriptSegments.meetingId, id),
    orderBy: (s, { asc }) => asc(s.segmentIndex),
  });

  if (segments.length === 0) {
    return NextResponse.json(
      { ok: false, error: "No transcript available for summarization." },
      { status: 400 },
    );
  }

  const transcript = segments
    .map((s) => `[${s.speakerLabel ?? "?"}] ${s.text}`)
    .join("\n");

  const result = await ai().summarize(transcript, customHeadings);

  // Upsert summary
  const existing = await db.query.summaries.findFirst({
    where: eq(schema.summaries.meetingId, id),
  });

  if (existing) {
    await db
      .update(schema.summaries)
      .set({
        headings: result.headings,
        rawText: result.rawText,
        generatedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.summaries.id, existing.id));
  } else {
    await db.insert(schema.summaries).values({
      meetingId: id,
      headings: result.headings,
      rawText: result.rawText,
      generatedAt: new Date(),
    });
  }

  return NextResponse.json({
    ok: true,
    summary: {
      headings: result.headings,
      rawText: result.rawText,
    },
  });
}
