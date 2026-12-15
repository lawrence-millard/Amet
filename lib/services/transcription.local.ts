// ─── Local Whisper entry point ──────────────────────────────────────────────
//
// Separate entry point on purpose: the local transcriber shells out to Python
// (faster-whisper and speechbrain), so it is imported dynamically by the service
// factory and never reaches a serverless build that does not select it.

export { WhisperTranscriptionService } from "./transcription";
