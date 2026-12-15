// ─── GET /api/meetings — list user's meetings; POST /api/meetings — create ──

import { NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { storage } from "@/lib/services";
import { v4 as uuid } from "uuid";

const SUPPORTED_TYPES = [
  "audio/mpeg",        // .mp3
  "audio/mp4",         // .m4a (some browsers)
  "audio/x-m4a",       // .m4a
  "audio/wav",         // .wav
  "audio/wave",        // .wav (alt)
  "audio/x-wav",       // .wav (alt)
  "audio/webm",        // .webm
  "audio/ogg",         // .ogg
  "audio/flac",        // .flac
];

const MAX_SIZE_MB = 120;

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
    if (audioSize !== null && audioSize > MAX_SIZE_MB * 1024 * 1024) {
      return NextResponse.json(
        { ok: false, error: `Audio file exceeds ${MAX_SIZE_MB} MB limit.` },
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

  // Create meeting
  await db.insert(schema.meetings).values({
    id: meetingId,
    userId: dbId,
    title,
    sourceType,
    audioR2Key,
    audioFormat,
    audioSizeBytes: audioSize,
    pastedTranscript: pastedTranscript,
    language,
    status: sourceType === "paste" ? "processing" : "uploaded",
  });

  // Create processing jobs
  if (sourceType === "paste") {
    // Materialize pasted text as transcript segments so AI jobs can read them.
    if (pastedTranscript) {
      await db.insert(schema.transcriptSegments).values({
        meetingId,
        segmentIndex: 0,
        speakerLabel: null,
        startTimeSeconds: 0,
        endTimeSeconds: 0,
        text: pastedTranscript,
      });
    }

    // For paste, create summary + action_items jobs (skip transcription)
    await db.insert(schema.processingJobs).values({
      meetingId,
      jobType: "summary",
      status: "pending",
    });
    await db.insert(schema.processingJobs).values({
      meetingId,
      jobType: "action_items",
      status: "pending",
    });
  } else {
    // For upload, create transcription job
    await db.insert(schema.processingJobs).values({
      meetingId,
      jobType: "transcription",
      status: "pending",
    });
  }

  return NextResponse.json({
    ok: true,
    meeting: {
      id: meetingId,
      title,
      sourceType,
      language,
      status: sourceType === "paste" ? "processing" : "uploaded",
    },
    uploadUrl,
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
