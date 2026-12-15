// ─── GET /api/meetings/upload-limits — effective audio size cap ─────────────
//
// The configured transcriber decides the cap (Groq's free tier: 25 MB per
// request; local Whisper: none). The upload form reads this so its client-side
// guard always matches what the server will actually enforce.

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { uploadLimitBytes } from "@/lib/services";

export async function GET() {
  await requireUser();

  const maxAudioBytes = uploadLimitBytes();
  return NextResponse.json({
    maxAudioBytes,
    maxAudioMB: maxAudioBytes === null ? null : Math.round(maxAudioBytes / (1024 * 1024)),
  });
}
