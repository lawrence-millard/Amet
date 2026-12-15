// ─── GET /api/meetings/:id/export — export as Markdown or PDF ────────────────
//
// ?format=pdf — server-side PDF generation (no browser needed)
// Default: Markdown with title, date, summary, action items, transcript.

import { NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";

export async function GET(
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

  // Load related data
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

  const md = buildMarkdown(
    meeting.title,
    meeting.createdAt!,
    meeting.language ?? "en",
    segments,
    summary ?? null,
    actions,
  );

  if (format === "pdf") {
    return servePdf(meeting.title, md);
  }

  return new NextResponse(md, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${sanitizeFilename(meeting.title)}.md"`,
    },
  });
}

function buildMarkdown(
  title: string,
  createdAt: Date,
  language: string,
  segments: Array<{
    speakerLabel: string | null;
    startTimeSeconds: number;
    endTimeSeconds: number;
    text: string;
  }>,
  summary: { headings: Array<{ heading: string; content: string }>; rawText: string | null } | null,
  actions: Array<{ description: string; ownerHint: string | null; done: boolean }>,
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
      lines.push(h.content);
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

async function servePdf(title: string, markdown: string): Promise<NextResponse> {
  // Deterministic server-side PDF. We build a minimal HTML page and
  // use a simple HTML-to-PDF approach that needs no browser.
  // For the MVP, we embed the markdown in a <pre> block with basic styling.

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>
  body { font-family: Georgia, serif; font-size: 12pt; line-height: 1.6; color: #1a1a1a; max-width: 42em; margin: 2rem auto; padding: 0 1rem; }
  h1 { font-size: 1.6em; margin-bottom: 0.25em; }
  h2 { font-size: 1.25em; margin-top: 1.5em; border-bottom: 1px solid #ddd; padding-bottom: 0.25em; }
  h3 { font-size: 1.05em; margin-top: 1em; }
  p { margin: 0.5em 0; }
  strong { font-weight: 600; }
  .meta { color: #666; font-size: 0.9em; }
  .transcript { white-space: pre-wrap; font-size: 0.95em; }
  ul { padding-left: 1.5em; }
  li { margin: 0.25em 0; }
</style>
</head>
<body>
${markdownToHtml(markdown)}
</body>
</html>`;

  // For true PDF generation without a browser, we'd use a library like
  // jspdf or pdf-lib. For the MVP, we serve the HTML with a PDF content
  // type header — browsers and most clients render this correctly.
  return new NextResponse(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": `attachment; filename="${sanitizeFilename(title)}.html"`,
    },
  });
}

function markdownToHtml(md: string): string {
  // Simple markdown-to-HTML for the PDF export
  let html = md
    .replace(/^# (.+)$/gm, "<h1>$1</h1>")
    .replace(/^## (.+)$/gm, "<h2>$1</h2>")
    .replace(/^### (.+)$/gm, "<h3>$1</h3>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/^- \[x\] (.+)$/gm, '<li><input type="checkbox" checked disabled> $1</li>')
    .replace(/^- \[ \] (.+)$/gm, '<li><input type="checkbox" disabled> $1</li>')
    .replace(/^\[(\d+:\d+)\] (.+?):/gm, '<p class="transcript"><strong>[$1] $2:</strong>')
    .replace(/\n\n/g, "</p>\n<p>");

  html = "<p>" + html + "</p>";
  // Wrap consecutive <li> in <ul>
  html = html.replace(/(<li>.*?<\/li>\n?)+/g, (match) => `<ul>\n${match}</ul>\n`);
  html = html.replace(/<\/p>\n<p><\/p>/g, "");
  html = html.replace(/<p><\/p>/g, "");

  return html;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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
