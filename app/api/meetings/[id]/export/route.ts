// ─── GET /api/meetings/:id/export — export as Markdown or PDF ────────────────
//
// ?format=pdf — server-side PDF generated with pdf-lib (no browser needed)
// Default: Markdown with title, date, summary, action items, transcript.

import { NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { checkUserRateLimit } from "@/lib/api-rate-limit";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import {
  isCitedSummarySection,
  summarySectionText,
  type SummarySection,
} from "@/lib/summary-sections";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { dbId } = await requireUser();
  const { id } = await params;

  const limited = checkUserRateLimit(dbId, "export");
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

  const [segments, summary, actions] = await Promise.all([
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
  ]);

  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") ?? "md";

  if (format === "pdf") {
    return servePdf(
      meeting.title,
      meeting.createdAt!,
      meeting.language ?? "en",
      segments,
      summary ?? null,
      actions,
    );
  }

  const md = buildMarkdown(
    meeting.title,
    meeting.createdAt!,
    meeting.language ?? "en",
    segments,
    summary ?? null,
    actions,
  );

  return new NextResponse(md, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${sanitizeFilename(meeting.title)}.md"`,
    },
  });
}

export function buildMarkdown(
  title: string,
  createdAt: Date,
  language: string,
  segments: Array<{
    id: string;
    speakerLabel: string | null;
    startTimeSeconds: number;
    endTimeSeconds: number;
    text: string;
  }>,
  summary: { headings: SummarySection[]; rawText: string | null } | null,
  actions: Array<{ description: string; ownerHint: string | null; done: boolean; segmentId: string | null }>,
): string {
  const lines: string[] = [];

  lines.push(`# ${title}`);
  lines.push("");
  lines.push(`**Date:** ${createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`);
  lines.push(`**Language:** ${language}`);
  lines.push("");

  if (summary) {
    lines.push("## Summary");
    lines.push("");
    for (const h of summary.headings) {
      lines.push(`### ${h.heading}`);
      lines.push("");
      lines.push(summarySectionText(h));
      lines.push("");
      if (isCitedSummarySection(h)) {
        for (const claim of h.claims) {
          for (const citation of claim.citations) {
            const segment = segments.find((candidate) => candidate.id === citation.segmentId);
            if (segment) {
              lines.push(`> Source [${formatTime(segment.startTimeSeconds)}]: “${citation.textSnippet}”`);
              lines.push("");
            }
          }
        }
      }
    }
    if (summary.headings.some((heading) => !isCitedSummarySection(heading))) {
      lines.push("_Receipts unavailable for earlier summary sections._");
      lines.push("");
    }
  }

  if (actions.length > 0) {
    lines.push("## Action Items");
    lines.push("");
    for (const a of actions) {
      const check = a.done ? "[x]" : "[ ]";
      const owner = a.ownerHint ? ` — *${a.ownerHint}*` : "";
      lines.push(`- ${check} ${a.description}${owner}`);
      const segment = a.segmentId
        ? segments.find((candidate) => candidate.id === a.segmentId)
        : undefined;
      if (segment) {
        lines.push(`  - Source [${formatTime(segment.startTimeSeconds)}]: “${segment.text}”`);
      }
    }
    lines.push("");
  }

  lines.push("## Transcript");
  lines.push("");

  if (segments.length === 0) {
    lines.push("*No transcript available.*");
  } else {
    for (const seg of segments) {
      const time = formatTime(seg.startTimeSeconds);
      const speaker = seg.speakerLabel ?? "Speaker";
      lines.push(`**[${time}] ${speaker}:** ${seg.text}`);
      lines.push("");
    }
  }

  return lines.join("\n");
}

async function servePdf(
  title: string,
  createdAt: Date,
  _language: string,
  segments: Array<{
    id: string;
    speakerLabel: string | null;
    startTimeSeconds: number;
    endTimeSeconds: number;
    text: string;
  }>,
  summary: { headings: SummarySection[]; rawText: string | null } | null,
  actions: Array<{ description: string; ownerHint: string | null; done: boolean; segmentId: string | null }>,
): Promise<NextResponse> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const boldFont = await doc.embedFont(StandardFonts.HelveticaBold);

  const margin = 60;
  const width = 595; // A4
  const contentWidth = width - margin * 2;
  let y = 792 - margin; // A4 height minus top margin
  const fontSize = 11;
  const headingSize = 16;
  const subHeadingSize = 13;
  const lineHeight = fontSize + 5;
  const darkGrey = rgb(0.15, 0.15, 0.15);
  const midGrey = rgb(0.4, 0.4, 0.4);

  function newPage() {
    const page = doc.addPage([width, 792]);
    y = 792 - margin;
    return page;
  }

  let page = doc.getPages()[0] ?? newPage();

  function writeLine(text: string, opts?: { font?: typeof font; size?: number; color?: typeof darkGrey }) {
    const f = opts?.font ?? font;
    const s = opts?.size ?? fontSize;
    const c = opts?.color ?? darkGrey;
    // Newlines can't be encoded by WinAnsi drawText — treat them as
    // paragraph separators and word-wrap each part on its own.
    for (const part of text.split(/\r?\n/)) {
      if (!part.trim()) {
        y -= lineHeight;
        continue;
      }
      // Strip characters outside WinAnsi (0-255) that Helvetica can't encode,
      // plus control characters. Non-Latin scripts, emoji, and special
      // symbols are replaced with "?".
      const safe = part.replace(/[^\x20-\xFF]/g, "?");
      // Word-wrap long lines
      const words = safe.split(" ");
      let line = "";
      for (const word of words) {
        const test = line ? line + " " + word : word;
        const w = f.widthOfTextAtSize(test, s);
        if (w > contentWidth && line) {
          if (y < margin) {
            page = newPage();
          }
          page.drawText(line, { x: margin, y, size: s, font: f, color: c });
          y -= lineHeight;
          line = word;
        } else {
          line = test;
        }
      }
      if (line) {
        if (y < margin) {
          page = newPage();
        }
        page.drawText(line, { x: margin, y, size: s, font: f, color: c });
        y -= lineHeight;
      }
    }
  }

  function spacer(h: number = 10) {
    y -= h;
    if (y < margin) {
      page = newPage();
    }
  }

  // Title
  writeLine(title, { font: boldFont, size: headingSize });
  spacer(6);

  // Meta
  writeLine(
    `${createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`,
    { size: 9, color: midGrey },
  );
  spacer(16);

  // Summary
  if (summary) {
    writeLine("Summary", { font: boldFont, size: subHeadingSize });
    spacer(8);

    for (const h of summary.headings) {
      writeLine(h.heading, { font: boldFont });
      spacer(2);
      writeLine(summarySectionText(h));
      if (isCitedSummarySection(h)) {
        for (const claim of h.claims) {
          for (const citation of claim.citations) {
            const segment = segments.find((candidate) => candidate.id === citation.segmentId);
            if (segment) {
              writeLine(`Source [${formatTime(segment.startTimeSeconds)}]: "${citation.textSnippet}"`, { size: 9, color: midGrey });
            }
          }
        }
      }
      spacer(8);
    }
    if (summary.headings.some((heading) => !isCitedSummarySection(heading))) {
      writeLine("Receipts unavailable for earlier summary sections.", { size: 9, color: midGrey });
    }
    spacer(8);
  }

  // Action Items
  if (actions.length > 0) {
    writeLine("Action Items", { font: boldFont, size: subHeadingSize });
    spacer(8);

    for (const a of actions) {
      const check = a.done ? "[x]" : "[ ]";
      const owner = a.ownerHint ? ` (${a.ownerHint})` : "";
      writeLine(`${check}  ${a.description}${owner}`);
      const segment = a.segmentId
        ? segments.find((candidate) => candidate.id === a.segmentId)
        : undefined;
      if (segment) {
        writeLine(`Source [${formatTime(segment.startTimeSeconds)}]: "${segment.text}"`, { size: 9, color: midGrey });
      }
      spacer(2);
    }
    spacer(12);
  }

  // Transcript
  writeLine("Transcript", { font: boldFont, size: subHeadingSize });
  spacer(8);

  if (segments.length === 0) {
    writeLine("(No transcript available)", { color: midGrey });
  } else {
    for (const seg of segments) {
      const time = formatTime(seg.startTimeSeconds);
      const speaker = seg.speakerLabel ?? "Speaker";
      writeLine(`[${time}] ${speaker}:`, { font: boldFont, size: 9 });
      writeLine(seg.text, { size: 10 });
      spacer(4);
    }
  }

  const pdfBytes = await doc.save();

  return new NextResponse(Buffer.from(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${sanitizeFilename(title)}.pdf"`,
    },
  });
}

function sanitizeFilename(title: string): string {
  return title
    .replace(/[^a-z0-9 -]/gi, "")
    .replace(/\s+/g, "-")
    .slice(0, 80)
    .toLowerCase() || "meeting";
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
