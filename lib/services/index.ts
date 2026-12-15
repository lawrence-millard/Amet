// ─── Service factory — picks real or fake implementations ──────────────────

import type {
  StorageService,
  TranscriptionService,
  TranscriptionResult,
  AIService,
} from "./types";
import { R2StorageService } from "./storage";
import { FakeStorageService } from "./storage.fake";
import { GroqTranscriptionService, groqMaxFileBytes } from "./transcription.groq";
import { FakeTranscriptionService } from "./transcription.fake";
import { OpenRouterAIService } from "./ai";
import { FakeAIService } from "./ai.fake";

// Start the background job worker (it decides for itself whether it should run)
import "./worker";

let _storage: StorageService | null = null;
let _transcription: TranscriptionService | null = null;
let _ai: AIService | null = null;

/** Use fake services only when FAKE_SERVICES=true is explicitly set. */
function shouldUseFakes(): boolean {
  return process.env.FAKE_SERVICES === "true";
}

/**
 * Which transcriber to use. Defaults to local so existing local dev and the
 * tests keep working; TRANSCRIBER=groq selects the hosted Whisper API.
 */
function transcriberKind(): "groq" | "local" {
  return (process.env.TRANSCRIBER ?? "local").trim().toLowerCase() === "groq"
    ? "groq"
    : "local";
}

/**
 * Resolves the transcriber on first use. The local implementation is imported
 * dynamically so a serverless build that selects Groq never loads the
 * Python-backed module.
 */
class LazyTranscriptionService implements TranscriptionService {
  private impl: Promise<TranscriptionService> | null = null;

  private load(): Promise<TranscriptionService> {
    if (!this.impl) {
      this.impl = (async () => {
        if (transcriberKind() === "groq") return new GroqTranscriptionService();
        const { WhisperTranscriptionService } = await import("./transcription.local");
        return new WhisperTranscriptionService();
      })();
      this.impl.catch(() => {
        this.impl = null;
      });
    }
    return this.impl;
  }

  async submit(key: string, language?: string): Promise<string> {
    return (await this.load()).submit(key, language);
  }

  async poll(externalId: string): Promise<TranscriptionResult | null> {
    return (await this.load()).poll(externalId);
  }

  async cancel(externalId: string): Promise<void> {
    return (await this.load()).cancel(externalId);
  }
}

export function storage(): StorageService {
  if (!_storage) {
    if (shouldUseFakes()) {
      _storage = new FakeStorageService();
    } else {
      _storage = new R2StorageService(); // throws if R2 creds missing
    }
  }
  return _storage;
}

export function transcription(): TranscriptionService {
  if (!_transcription) {
    if (shouldUseFakes()) {
      _transcription = new FakeTranscriptionService();
    } else {
      _transcription = new LazyTranscriptionService();
    }
  }
  return _transcription;
}

export function ai(): AIService {
  if (!_ai) {
    if (shouldUseFakes()) {
      _ai = new FakeAIService();
    } else {
      _ai = new OpenRouterAIService(); // throws if key missing
    }
  }
  return _ai;
}

/**
 * The largest audio upload the configured transcriber can actually process,
 * or null when the backend has no per-request cap (local Whisper). The Groq
 * cap applies only when Groq is the configured transcriber — a local Whisper
 * setup must keep accepting the recordings it can handle.
 */
export function uploadLimitBytes(): number | null {
  return transcriberKind() === "groq" ? groqMaxFileBytes() : null;
}

/** Force fake services (for tests). */
export function enableFakeServices(): void {
  _storage = new FakeStorageService();
  _transcription = new FakeTranscriptionService();
  _ai = new FakeAIService();
}

/** @deprecated Use enableFakeServices instead. */
export const useFakeServices = enableFakeServices;

/** Test-only: swap the transcription implementation (e.g. Groq against mocked HTTP). */
export function setTranscriptionService(service: TranscriptionService): void {
  _transcription = service;
}

/** Test-only access to the fake instances. */
export function fakeStorage(): FakeStorageService {
  if (!(_storage instanceof FakeStorageService))
    throw new Error("Fake storage not active");
  return _storage;
}

export function fakeTranscription(): FakeTranscriptionService {
  if (!(_transcription instanceof FakeTranscriptionService))
    throw new Error("Fake transcription not active");
  return _transcription;
}
