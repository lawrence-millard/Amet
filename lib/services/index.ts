// ─── Service factory — picks real or fake implementations ──────────────────

import type { StorageService, TranscriptionService, AIService } from "./types";
import { R2StorageService } from "./storage";
import { FakeStorageService } from "./storage.fake";
import { WhisperTranscriptionService } from "./transcription";
import { FakeTranscriptionService } from "./transcription.fake";
import { OpenRouterAIService } from "./ai";
import { FakeAIService } from "./ai.fake";

// Start the background job worker
import "./worker";

let _storage: StorageService | null = null;
let _transcription: TranscriptionService | null = null;
let _ai: AIService | null = null;

/** Use fake services when FAKE_SERVICES=true or credentials are missing. */
function shouldUseFakes(): boolean {
  if (process.env.FAKE_SERVICES === "true") return true;
  // If R2 credentials are missing, use fakes for storage
  if (!process.env.R2_ACCOUNT_ID || !process.env.R2_ACCESS_KEY_ID) return true;
  // If OpenRouter key is missing, use fakes for AI
  if (!process.env.OPENROUTER_API_KEY) return true;
  return false;
}

export function storage(): StorageService {
  if (!_storage) {
    _storage = shouldUseFakes() ? new FakeStorageService() : new R2StorageService();
  }
  return _storage;
}

export function transcription(): TranscriptionService {
  if (!_transcription) {
    _transcription = shouldUseFakes()
      ? new FakeTranscriptionService()
      : new WhisperTranscriptionService();
  }
  return _transcription;
}

export function ai(): AIService {
  if (!_ai) {
    _ai = shouldUseFakes() ? new FakeAIService() : new OpenRouterAIService();
  }
  return _ai;
}

/** Force fake services (for tests). */
export function useFakeServices(): void {
  _storage = new FakeStorageService();
  _transcription = new FakeTranscriptionService();
  _ai = new FakeAIService();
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
