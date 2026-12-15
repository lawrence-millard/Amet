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

/** Use fake services only when FAKE_SERVICES=true is explicitly set. */
function shouldUseFakes(): boolean {
  return process.env.FAKE_SERVICES === "true";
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
      _transcription = new WhisperTranscriptionService(); // no creds needed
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

/** Force fake services (for tests). */
export function enableFakeServices(): void {
  _storage = new FakeStorageService();
  _transcription = new FakeTranscriptionService();
  _ai = new FakeAIService();
}

/** @deprecated Use enableFakeServices instead. */
export const useFakeServices = enableFakeServices;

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
