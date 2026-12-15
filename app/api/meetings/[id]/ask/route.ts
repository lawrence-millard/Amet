// ─── POST /api/meetings/:id/ask — ask a question about a meeting ────────────
//
// Answers from the meeting's transcript only. Returns citations with segment
// IDs that link to transcript positions. If the answer is not in the
// transcript, returns answered: false.

import { NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { checkUserRateLimit } from "@/lib/api-rate-limit";
import { parseQuestion } from "@/lib/validation";
import { ai } from "@/lib/services";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { dbId } = await requireUser();
  const { id } = await params;

  const limited = checkUserRateLimit(dbId, "ask");
  if (limited) return limited;

  // Scope to this user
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

  if (meeting.status !== "completed") {
    return NextResponse.json(
      { ok: false, error: "Meeting is not ready for questions." },
      { status: 400 },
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

  const parsedQuestion = parseQuestion(body.question);
  if (!parsedQuestion.ok) {
    return NextResponse.json(
      { ok: false, error: parsedQuestion.error },
      { status: 400 },
    );
  }
  const { question } = parsedQuestion;

  // Load transcript segments
  const segments = await db.query.transcriptSegments.findMany({
    where: eq(schema.transcriptSegments.meetingId, id),
    orderBy: (s, { asc }) => asc(s.segmentIndex),
  });

  if (segments.length === 0) {
    return NextResponse.json(
      { ok: false, error: "No transcript available." },
      { status: 400 },
    );
  }

  // Build transcript text for the AI
  const transcript = segments
    .map((s) => `[${s.speakerLabel ?? "?"} ${formatTime(s.startTimeSeconds)}] ${s.text}`)
    .join("\n");

  // Call AI service
  try {
    const result = await ai().ask(
      transcript,
      segments.map((s) => ({
        id: s.id,
        text: s.text,
        speakerLabel: s.speakerLabel,
        startTimeSeconds: s.startTimeSeconds,
      })),
      question,
    );

    // Save the Q&A entry
    await db.insert(schema.qaEntries).values({
      meetingId: id,
      question,
      answer: result.answer,
      citations: result.citations,
    });

    return NextResponse.json({
      ok: true,
      answer: result.answer,
      answered: result.answered,
      citations: result.citations,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[ask] AI error:", msg);
    return NextResponse.json(
      { ok: false, error: "Failed to answer the question. The AI service may be unavailable." },
      { status: 502 },
    );
  }
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
