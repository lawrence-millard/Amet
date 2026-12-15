// ─── Groq Whisper transcription over the OpenAI-compatible audio API ────────
//
// Groq's /audio/transcriptions endpoint is synchronous: one request carries the
// audio and returns the transcript. submit() therefore only records what poll()
// needs (the local audio path plus the requested language) and returns it as the
// external ID; poll() performs the HTTP call and maps verbose_json segments.
//
// Groq returns no speaker information at all, so every segment carries the
// single honest label "Speaker 1". Inventing more than one speaker would be a
// fabrication.
//
// No Python, torch or speechbrain is involved: this module only reads a file and
// talks HTTP, so it is safe to import in a serverless build.

import { readFile } from "node:fs/promises";
import { basename, extname } from "node:path";
import { timeoutWithinBudget } from "./budget";
import type { TranscriptionResult, TranscriptionService, TranscriptSegment } from "./types";

const GROQ_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
const GROQ_MODEL = "whisper-large-v3-turbo";
// Kept below the routes' 60 s function limit so a slow request fails with a
// recorded error (and a retryable job) instead of being killed mid-flight.
// Shrunk further when the invocation budget is running out.
const DEFAULT_TIMEOUT_MS = 45_000;
const MAX_TIMEOUT_MS = 50_000;
const SPEAKER_LABEL = "Speaker 1";

/** Re-encode hint shared by every over-limit message, so a user always gets a
 * working path instead of a dead end. */
export const REENCODE_HINT =
  "Re-encode to a smaller mono file (for example: ffmpeg -i input.m4a -ac 1 -b:a 64k output.mp3) or split the recording into parts, then upload again.";

/**
 * The per-request audio size limit of the transcription service. Groq's free
 * tier rejects larger files with HTTP 413. Override with GROQ_MAX_FILE_MB for
 * a tier with a higher cap. Read on every call so tests can shrink it.
 */
export function groqMaxFileBytes(): number {
  const configured = Number(process.env.GROQ_MAX_FILE_MB);
  const mb =
    Number.isFinite(configured) && configured > 0 ? configured : 25;
  return Math.round(mb * 1024 * 1024);
}

export class AudioTooLargeError extends Error {
  readonly sizeBytes: number;
  readonly limitBytes: number;
  constructor(sizeBytes: number, limitBytes: number) {
    super(
      `Audio file is ${mb(sizeBytes)} MB — over the ${mb(limitBytes)} MB ` +
        `per-request transcription limit. ${REENCODE_HINT}`,
    );
    this.name = "AudioTooLargeError";
    this.sizeBytes = sizeBytes;
    this.limitBytes = limitBytes;
  }
}

function mb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}

const CONTENT_TYPES: Record<string, string> = {
  ".flac": "audio/flac",
  ".m4a": "audio/mp4",
  ".mp3": "audio/mpeg",
  ".mp4": "audio/mp4",
  ".mpeg": "audio/mpeg",
  ".mpga": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".webm": "audio/webm",
};

interface GroqSegment {
  start: number;
  end: number;
  text: string;
}

interface GroqVerboseJson {
  segments?: GroqSegment[];
  language?: string;
  duration?: number;
  text?: string;
}

interface ExternalId {
  key: string;
  language: string | null;
}

export class GroqTranscriptionService implements TranscriptionService {
  /** Synchronous API: the external ID carries the audio path for poll(). */
  async submit(key: string, language?: string): Promise<string> {
    const id: ExternalId = { key, language: language?.trim().toLowerCase() || null };
    return JSON.stringify(id);
  }

  async poll(externalId: string): Promise<TranscriptionResult | null> {
    const { key, language } = parseExternalId(externalId);
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      throw new Error("GROQ_API_KEY is not set; cannot transcribe with Groq");
    }

    const audio = await readAudio(key);

    const limitBytes = groqMaxFileBytes();
    if (audio.length > limitBytes) {
      // Fail before the request: Groq would answer 413 and the transcript
      // would never arrive. The message carries the working path.
      throw new AudioTooLargeError(audio.length, limitBytes);
    }

    const form = new FormData();
    form.append(
      "file",
      new Blob([new Uint8Array(audio)], { type: CONTENT_TYPES[extname(key).toLowerCase()] ?? "application/octet-stream" }),
      basename(key),
    );
    form.append("model", GROQ_MODEL);
    form.append("response_format", "verbose_json");
    form.append("temperature", "0");
    if (language) form.append("language", language);

    let response: Response;
    try {
      response = await fetch(GROQ_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
        signal: AbortSignal.timeout(resolveTimeoutMs()),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Groq transcription request failed: ${message}`);
    }

    const body = await response.text();
    if (!response.ok) {
      // Throwing keeps the job retryable: the pipeline increments the attempt
      // and resets it to pending. A transcript is never fabricated.
      if (response.status === 413) {
        // The service rejected the file on size; tell the user the way out
        // rather than leaving a bare status code on a failed meeting.
        throw new Error(
          `Groq transcription failed (413): the audio is over the ` +
            `${(limitBytes / (1024 * 1024)).toFixed(0)} MB per-request limit. ` +
            REENCODE_HINT,
        );
      }
      throw new Error(`Groq transcription failed (${response.status}): ${summarise(body)}`);
    }

    let payload: GroqVerboseJson;
    try {
      payload = JSON.parse(body) as GroqVerboseJson;
    } catch {
      throw new Error(`Groq transcription returned unparseable JSON: ${summarise(body)}`);
    }

    const segments: TranscriptSegment[] = (payload.segments ?? [])
      .map((segment) => ({
        speakerLabel: SPEAKER_LABEL,
        startTimeSeconds: Number(segment.start),
        endTimeSeconds: Number(segment.end),
        text: (segment.text ?? "").trim(),
      }))
      .filter((segment) => segment.text.length > 0);

    const lastEnd = segments.length > 0 ? segments[segments.length - 1].endTimeSeconds : 0;

    return {
      segments,
      language: payload.language ?? language ?? "en",
      durationSeconds: typeof payload.duration === "number" ? payload.duration : lastEnd,
    };
  }

  async cancel(_externalId: string): Promise<void> {
    // One request per transcription: there is nothing in flight to cancel.
  }
}

/** The timeout this call may use, exposed for tests. */
export function resolveTimeoutMs(): number {
  const configured = Number(process.env.GROQ_TIMEOUT_MS);
  const capped = Math.min(
    Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_TIMEOUT_MS,
    MAX_TIMEOUT_MS,
  );
  return timeoutWithinBudget(capped);
}

function parseExternalId(externalId: string): ExternalId {
  try {
    const parsed = JSON.parse(externalId) as Partial<ExternalId>;
    if (typeof parsed.key === "string" && parsed.key.length > 0) {
      return { key: parsed.key, language: parsed.language ?? null };
    }
  } catch {
    // Older or plain-path IDs: treat the whole string as the audio path.
  }
  return { key: externalId, language: null };
}

async function readAudio(key: string): Promise<Buffer> {
  try {
    return await readFile(key);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Groq transcription could not read audio at ${key}: ${message}`);
  }
}

function summarise(body: string): string {
  const text = body.trim().replace(/\s+/g, " ");
  return text.length > 300 ? `${text.slice(0, 300)}…` : text || "(empty response)";
}
