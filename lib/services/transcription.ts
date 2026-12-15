// ─── Local Whisper transcription via faster-whisper ─────────────────────────
//
// Calls a Python script that uses faster-whisper (CTranslate2) for local
// speech-to-text. No API key needed. The Python script must be runnable
// from the project's .venv.
//
// Model size defaults to "tiny" for fast local testing. Set
// WHISPER_MODEL=small|medium|large-v3 for better accuracy.

import { execFile } from "node:child_process";
import { join } from "node:path";
import type { TranscriptionService, TranscriptionResult, TranscriptSegment } from "./types";

const VENV_PYTHON = join(process.cwd(), ".venv/bin/python3");
const WHISPER_SCRIPT = join(process.cwd(), "lib/services/whisper_transcribe.py");

const MODEL = process.env.WHISPER_MODEL ?? "tiny";

interface WhisperOutput {
  segments: Array<{
    start: number;
    end: number;
    text: string;
  }>;
  language: string;
  duration: number;
}

export class WhisperTranscriptionService implements TranscriptionService {
  async submit(key: string, _language?: string): Promise<string> {
    // Whisper is synchronous — we return the file path as the "external ID"
    // and complete immediately. The key is the local filesystem path.
    return key;
  }

  async poll(externalId: string): Promise<TranscriptionResult | null> {
    const filePath = resolveAudioPath(externalId);
    const output = await runWhisper(filePath);

    const segments: TranscriptSegment[] = output.segments.map((seg) => ({
      speakerLabel: "Speaker 1",  // No diarisation in local Whisper
      startTimeSeconds: seg.start,
      endTimeSeconds: seg.end,
      text: seg.text.trim(),
    }));

    return {
      segments,
      language: output.language,
      durationSeconds: output.duration,
    };
  }

  async cancel(_externalId: string): Promise<void> {
    // No-op: local processing can't be cancelled mid-flight
  }
}

function resolveAudioPath(key: string): string {
  // If the key is already an absolute path (from downloadAudioForTranscription),
  // use it directly.
  if (key.startsWith("/") || key.startsWith(".")) {
    return key;
  }
  // For local S3, the file is stored under .local-s3/{bucket}/{key}
  const bucket = process.env.R2_BUCKET ?? "amet-local";
  return join(process.cwd(), ".local-s3", bucket, key);
}

function runWhisper(filePath: string): Promise<WhisperOutput> {
  return new Promise((resolve, reject) => {
    execFile(
      VENV_PYTHON,
      [WHISPER_SCRIPT, filePath, MODEL],
      {
        timeout: 300_000, // 5 minutes
        maxBuffer: 1024 * 1024 * 10,
      },
      (err, stdout, stderr) => {
        if (err) {
          reject(
            new Error(
              `Whisper failed: ${err.message}\n${stderr?.slice(0, 500) ?? ""}`,
            ),
          );
          return;
        }

        try {
          const output: WhisperOutput = JSON.parse(stdout);
          resolve(output);
        } catch {
          reject(
            new Error(`Whisper output parse error: ${stdout.slice(0, 300)}`),
          );
        }
      },
    );
  });
}
