// ─── PATCH /api/meetings/[id]/summary — regenerate guided cited summary ─────

import { NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { checkUserRateLimit } from "@/lib/api-rate-limit";
import {
  parseCustomHeadings,
  parseSummaryLanguage,
  parseTemplateId,
} from "@/lib/validation";
import { ai } from "@/lib/services";
import {
  resolveSummaryOptions,
  transcriptForSummary,
} from "@/lib/guided-summary";
import { persistGeneratedActionItems } from "@/lib/services/action-items";
import type { SummaryResult } from "@/lib/services/types";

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
    return NextResponse.json({ ok: false, error: "Meeting not found." }, { status: 404 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const parsedHeadings = parseCustomHeadings(body.headings);
  if (!parsedHeadings.ok) {
    return NextResponse.json({ ok: false, error: parsedHeadings.error }, { status: 400 });
  }
  const parsedLanguage = parseSummaryLanguage(body.summaryLanguage);
  if (!parsedLanguage.ok) {
    return NextResponse.json({ ok: false, error: parsedLanguage.error }, { status: 400 });
  }
  const parsedTemplate = parseTemplateId(body.summaryTemplateId);
  if (!parsedTemplate.ok) {
    return NextResponse.json({ ok: false, error: parsedTemplate.error }, { status: 400 });
  }

  const segments = await db.query.transcriptSegments.findMany({
    where: eq(schema.transcriptSegments.meetingId, id),
    orderBy: (segment, { asc }) => asc(segment.segmentIndex),
  });
  if (segments.length === 0) {
    return NextResponse.json(
      { ok: false, error: "No transcript available for summarization." },
      { status: 400 },
    );
  }

  const options = await resolveSummaryOptions(meeting, segments);
  let summaryTemplateId = meeting.summaryTemplateId;
  if (body.summaryTemplateId !== undefined) {
    summaryTemplateId = parsedTemplate.templateId;
    if (summaryTemplateId) {
      const template = await db.query.summaryTemplates.findFirst({
        where: and(
          eq(schema.summaryTemplates.id, summaryTemplateId),
          eq(schema.summaryTemplates.userId, dbId),
        ),
      });
      if (!template) {
        return NextResponse.json(
          { ok: false, error: "Summary template not found." },
          { status: 404 },
        );
      }
      options.headings = template.headings;
    } else {
      options.headings = undefined;
    }
  }
  if (parsedHeadings.headings !== undefined) {
    options.headings = parsedHeadings.headings;
    summaryTemplateId = null;
  }
  if (parsedLanguage.summaryLanguage !== undefined) {
    options.outputLanguage = parsedLanguage.summaryLanguage;
  }

  let result: SummaryResult;
  try {
    result = await ai().summarize(transcriptForSummary(segments), options);
  } catch {
    return NextResponse.json(
      { ok: false, error: "Could not generate a source-cited summary. Your existing summary is unchanged." },
      { status: 502 },
    );
  }

  const generatedAt = new Date();
  const existing = await db.query.summaries.findFirst({
    where: eq(schema.summaries.meetingId, id),
  });
  if (existing) {
    await db
      .update(schema.summaries)
      .set({
        headings: result.headings,
        rawText: result.rawText,
        generatedAt,
        updatedAt: new Date(),
      })
      .where(eq(schema.summaries.id, existing.id));
  } else {
    await db.insert(schema.summaries).values({
      meetingId: id,
      headings: result.headings,
      rawText: result.rawText,
      generatedAt,
    });
  }

  await db
    .update(schema.meetings)
    .set({
      summaryTemplateId,
      summaryLanguage: options.outputLanguage ?? "match",
      updatedAt: new Date(),
    })
    .where(and(eq(schema.meetings.id, id), eq(schema.meetings.userId, dbId)));
  await persistGeneratedActionItems(id, result.actionItems);

  return NextResponse.json({
    ok: true,
    summary: {
      headings: result.headings,
      rawText: result.rawText,
      generatedAt,
    },
  });
}
