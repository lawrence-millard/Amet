// ─── Local Whisper transcription via faster-whisper ─────────────────────────
//
// Calls a Python script that uses faster-whisper (CTranslate2) for local
// speech-to-text. No API key needed. The Python script must be runnable
// from the project's .venv.
//
// Model size defaults to "tiny" for fast local testing. Set
// WHISPER_MODEL=small|medium|large-v3 for better accuracy.
//
// Speaker labels come from offline diarisation: one speechbrain ECAPA
// embedding per Whisper segment (speaker_embed.py), then agglomerative
// clustering (diarisation.ts). No paid service and no API key. Set
// DIARISATION=off to skip labelling; segments then carry a null label rather
// than a made-up one.

import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assignSpeakerLabels } from "./diarisation";
import type { TranscriptionService, TranscriptionResult, TranscriptSegment } from "./types";

const VENV_PYTHON = join(process.cwd(), ".venv/bin/python3");
const WHISPER_SCRIPT = join(process.cwd(), "lib/services/whisper_transcribe.py");
const SPEAKER_SCRIPT = join(process.cwd(), "lib/services/speaker_embed.py");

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

    const labels = await labelSpeakers(filePath, output.segments);

    const segments: TranscriptSegment[] = output.segments.map((seg, index) => ({
      speakerLabel: labels ? labels[index] : null,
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

/**
 * Diarise the audio into per-segment speaker labels. Returns null when
 * diarisation is switched off or the embedder fails, so the caller can keep
 * the transcript without inventing a single speaker for everyone.
 */
async function labelSpeakers(
  filePath: string,
  segments: WhisperOutput["segments"],
): Promise<string[] | null> {
  if (process.env.DIARISATION === "off" || segments.length === 0) return null;

  try {
    const embeddings = await runSpeakerEmbeddings(filePath, segments);
    if (embeddings.length !== segments.length) {
      throw new Error(
        `expected ${segments.length} embeddings, got ${embeddings.length}`,
      );
    }
    return assignSpeakerLabels(embeddings);
  } catch (error) {
    console.error(
      "[diarisation] speaker labelling failed; transcript kept with unknown speakers:",
      error instanceof Error ? error.message : String(error),
    );
    return null;
  }
}

async function runSpeakerEmbeddings(
  filePath: string,
  segments: WhisperOutput["segments"],
): Promise<Array<number[] | null>> {
  const dir = await mkdtemp(join(tmpdir(), "amet-diarise-"));
  const segmentsPath = join(dir, "segments.json");
  try {
    await writeFile(
      segmentsPath,
      JSON.stringify(segments.map((seg) => [seg.start, seg.end])),
    );
    return await new Promise<Array<number[] | null>>((resolve, reject) => {
      execFile(
        VENV_PYTHON,
        [SPEAKER_SCRIPT, filePath, segmentsPath],
        {
          timeout: 900_000, // 15 minutes: the first run downloads the model
          maxBuffer: 1024 * 1024 * 64,
        },
        (err, stdout, stderr) => {
          if (err) {
            reject(
              new Error(
                `Speaker embedding failed: ${err.message}\n${stderr?.slice(0, 500) ?? ""}`,
              ),
            );
            return;
          }
          try {
            resolve(JSON.parse(stdout));
          } catch {
            reject(
              new Error(
                `Speaker embedding output parse error: ${stdout.slice(0, 300)}`,
              ),
            );
          }
        },
      );
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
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
