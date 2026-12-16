// ─── GET /api/meetings — list user's meetings; POST /api/meetings — create ──

import { NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { checkUserRateLimit } from "@/lib/api-rate-limit";
import { storage, uploadLimitBytes } from "@/lib/services";
import { createPastedMeeting } from "@/lib/services/meeting-creation";
import { v4 as uuid } from "uuid";
import {
  parsePrivateNotes,
  parseSummaryLanguage,
  parseTemplateId,
} from "@/lib/validation";

export const runtime = "nodejs";
export const maxDuration = 60;

const SUPPORTED_TYPES = [
  "audio/mpeg",
  "audio/mp4",
  "audio/x-m4a",
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
  "audio/webm",
  "audio/ogg",
  "audio/flac",
];

// ─── GET ─────────────────────────────────────────────────────────────────────

export async function GET() {
  const { dbId } = await requireUser();

  const rows = await db.query.meetings.findMany({
    where: and(
      eq(schema.meetings.userId, dbId),
      isNull(schema.meetings.deletedAt),
    ),
    orderBy: (m, { desc }) => desc(m.createdAt),
  });

  const meetings = rows.map((m) => ({
    id: m.id,
    title: m.title,
    sourceType: m.sourceType,
    audioFormat: m.audioFormat,
    audioDurationSeconds: m.audioDurationSeconds,
    language: m.language,
    status: m.status,
    createdAt: m.createdAt,
  }));

  return NextResponse.json({ meetings });
}

// ─── POST ────────────────────────────────────────────────────────────────────

export async function POST(request: Request) {
  const { dbId } = await requireUser();

  const limited = checkUserRateLimit(dbId, "upload");
  if (limited) return limited;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400 },
    );
  }

  const title =
    typeof body.title === "string" && body.title.trim()
      ? body.title.trim()
      : null;
  const sourceType =
    body.sourceType === "paste" ? "paste" : "upload";
  const pastedTranscript =
    sourceType === "paste" && typeof body.pastedTranscript === "string"
      ? body.pastedTranscript
      : null;
  const language =
    typeof body.language === "string" && body.language.trim()
      ? body.language.trim()
      : "en";
  const audioContentType =
    typeof body.contentType === "string" ? body.contentType : null;
  const audioSize =
    typeof body.size === "number" && Number.isFinite(body.size)
      ? body.size
      : null;
  const parsedNotes = parsePrivateNotes(body.privateNotes);
  const parsedLanguage = parseSummaryLanguage(body.summaryLanguage);
  const parsedTemplate = parseTemplateId(body.summaryTemplateId);
  if (!parsedNotes.ok) {
    return NextResponse.json({ ok: false, error: parsedNotes.error }, { status: 400 });
  }
  if (!parsedLanguage.ok) {
    return NextResponse.json({ ok: false, error: parsedLanguage.error }, { status: 400 });
  }
  if (!parsedTemplate.ok) {
    return NextResponse.json({ ok: false, error: parsedTemplate.error }, { status: 400 });
  }
  const summaryLanguage = parsedLanguage.summaryLanguage ?? "match";
  const summaryTemplateId = parsedTemplate.templateId;

  // Validate
  if (!title) {
    return NextResponse.json(
      { ok: false, error: "Meeting title is required." },
      { status: 400 },
    );
  }

  if (sourceType === "paste" && !pastedTranscript) {
    return NextResponse.json(
      { ok: false, error: "Transcript text is required for pasted transcripts." },
      { status: 400 },
    );
  }

  if (sourceType === "upload") {
    if (!audioContentType) {
      return NextResponse.json(
        { ok: false, error: "Audio content type is required." },
        { status: 400 },
      );
    }
    if (!SUPPORTED_TYPES.includes(audioContentType)) {
      return NextResponse.json(
        { ok: false, error: `Unsupported audio format. Supported: MP3, M4A, WAV, WebM, OGG, FLAC.` },
        { status: 400 },
      );
    }
    const limitBytes = uploadLimitBytes();
    if (audioSize !== null && limitBytes !== null && audioSize > limitBytes) {
      return NextResponse.json(
        {
          ok: false,
          error:
            `Audio file exceeds the ${Math.round(limitBytes / (1024 * 1024))} MB per-request transcription ` +
            `limit. Re-encode to a smaller mono file (for example: ` +
            `ffmpeg -i input.m4a -ac 1 -b:a 64k output.mp3) or split the ` +
            `recording into parts, then upload again.`,
        },
        { status: 400 },
      );
    }
  }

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
        { status: 400 },
      );
    }
  }

  // Build audio R2 key
  const meetingId = uuid();
  let audioR2Key: string | null = null;
  let audioFormat: string | null = null;
  let uploadUrl: string | null = null;

  if (sourceType === "upload" && audioContentType) {
    const ext = mimeToExt(audioContentType);
    audioFormat = ext;
    audioR2Key = `users/${dbId}/meetings/${meetingId}/audio.${ext}`;
    uploadUrl = await storage().presignedUploadUrl(audioR2Key, audioContentType);
  }

  let processingTriggered: boolean | undefined;
  if (sourceType === "paste" && pastedTranscript) {
    processingTriggered = await createPastedMeeting({
      id: meetingId,
      userId: dbId,
      title,
      language,
      transcript: pastedTranscript,
      privateNotes: parsedNotes.privateNotes,
      summaryTemplateId,
      summaryLanguage,
    });
  } else {
    // Upload jobs are created only after the browser commits its completed PUT.
    await db.insert(schema.meetings).values({
      id: meetingId,
      userId: dbId,
      title,
      sourceType,
      audioR2Key,
      audioFormat,
      audioSizeBytes: audioSize,
      privateNotes: parsedNotes.privateNotes,
      summaryTemplateId,
      summaryLanguage,
      language,
      status: "awaiting_upload",
    });
  }

  return NextResponse.json({
    ok: true,
    meeting: {
      id: meetingId,
      title,
      sourceType,
      language,
      status: sourceType === "paste" ? "processing" : "awaiting_upload",
    },
    uploadUrl,
    processingTriggered,
  });
}

function mimeToExt(mime: string): string {
  const map: Record<string, string> = {
    "audio/mpeg": "mp3",
    "audio/mp4": "m4a",
    "audio/x-m4a": "m4a",
    "audio/wav": "wav",
    "audio/wave": "wav",
    "audio/x-wav": "wav",
    "audio/webm": "webm",
    "audio/ogg": "ogg",
    "audio/flac": "flac",
  };
  return map[mime] ?? "mp3";
}
