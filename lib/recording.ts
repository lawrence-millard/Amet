export const RECORDING_AUDIO_BIT_RATE = 64_000;
export const RECORDING_CHUNK_MS = 1_000;

export const RECORDING_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/ogg",
] as const;

export type RecordingSource = "tab" | "microphone";
export type RecordingStatus = "idle" | "recording" | "paused" | "stopped";
export type RecordingStopReason =
  | "user"
  | "share-ended"
  | "size-limit"
  | "recorder-error"
  | "page-unload";

export interface RecordingSnapshot {
  status: RecordingStatus;
  bytes: number;
  elapsedMs: number;
  mimeType: string | null;
}

export interface RecordingResult {
  blob: Blob;
  bytes: number;
  elapsedMs: number;
  mimeType: string;
  reason: RecordingStopReason;
  error: Error | null;
}

export interface RecordingStartOptions {
  source: RecordingSource;
  includeMicrophone: boolean;
  maxBytes: number | null;
}

interface RecordingCallbacks {
  onUpdate?: (snapshot: RecordingSnapshot) => void;
  onComplete?: (result: RecordingResult) => void;
}

interface RecordingDependencies extends RecordingCallbacks {
  mediaDevices?: MediaDevices;
  MediaRecorderCtor?: typeof MediaRecorder;
  AudioContextCtor?: typeof AudioContext;
  now?: () => number;
}

export class RecordingError extends Error {
  constructor(
    message: string,
    readonly code: "unsupported" | "permission-denied" | "no-tab-audio" | "recorder-error",
  ) {
    super(message);
    this.name = "RecordingError";
  }
}

export function baseRecordingMimeType(mimeType: string): string {
  const base = mimeType.split(";", 1)[0].toLowerCase();
  return base === "audio/ogg" ? base : "audio/webm";
}

export function selectRecordingMimeType(
  MediaRecorderCtor: Pick<typeof MediaRecorder, "isTypeSupported">,
): string | null {
  return RECORDING_MIME_TYPES.find((type) => MediaRecorderCtor.isTypeSupported(type)) ?? null;
}

export function formatRecordingTime(elapsedMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1_000));
  const hours = Math.floor(totalSeconds / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export class BrowserAudioRecorder {
  private recorder: MediaRecorder | null = null;
  private streams: MediaStream[] = [];
  private audioContext: AudioContext | null = null;
  private endedListeners: Array<{ track: MediaStreamTrack; listener: () => void }> = [];
  private chunks: Blob[] = [];
  private bytes = 0;
  private elapsedBeforeRun = 0;
  private startedAt: number | null = null;
  private status: RecordingStatus = "idle";
  private mimeType: string | null = null;
  private maxBytes: number | null = null;
  private stopReason: RecordingStopReason = "user";
  private stopRequested = false;
  private recorderError: Error | null = null;
  private completion: Promise<RecordingResult> | null = null;
  private resolveCompletion: ((result: RecordingResult) => void) | null = null;
  private result: RecordingResult | null = null;
  private generation = 0;
  private readonly now: () => number;
  private readonly onUpdate?: (snapshot: RecordingSnapshot) => void;
  private readonly onComplete?: (result: RecordingResult) => void;

  constructor(private readonly dependencies: RecordingDependencies = {}) {
    this.now = dependencies.now ?? (() => Date.now());
    this.onUpdate = dependencies.onUpdate;
    this.onComplete = dependencies.onComplete;
  }

  getSnapshot(): RecordingSnapshot {
    return {
      status: this.status,
      bytes: this.bytes,
      elapsedMs: this.getElapsedMs(),
      mimeType: this.mimeType,
    };
  }

  async start(options: RecordingStartOptions): Promise<{ warning: string | null }> {
    if (this.status === "recording" || this.status === "paused") {
      throw new RecordingError("A recording is already in progress.", "recorder-error");
    }

    const MediaRecorderCtor = this.dependencies.MediaRecorderCtor ?? globalThis.MediaRecorder;
    if (!MediaRecorderCtor) {
      throw new RecordingError(
        "This browser cannot record audio here. Upload an audio file instead.",
        "unsupported",
      );
    }
    const mimeType = selectRecordingMimeType(MediaRecorderCtor);
    if (!mimeType) {
      throw new RecordingError(
        "This browser has no supported WebM or Ogg audio recorder. Upload an audio file instead.",
        "unsupported",
      );
    }

    const mediaDevices = this.dependencies.mediaDevices ?? navigator.mediaDevices;
    if (!mediaDevices) {
      throw new RecordingError(
        "This browser does not expose media capture. Upload an audio file instead.",
        "unsupported",
      );
    }

    const generation = ++this.generation;
    this.resetForStart(mimeType, options.maxBytes);
    let warning: string | null = null;

    try {
      let tabStream: MediaStream | null = null;
      let microphoneStream: MediaStream | null = null;

      if (options.source === "tab") {
        if (typeof mediaDevices.getDisplayMedia !== "function") {
          throw new RecordingError(
            "Browser-tab audio is aimed at desktop Chrome and Edge. This browser does not offer tab capture; use microphone only or upload a file.",
            "unsupported",
          );
        }
        tabStream = await mediaDevices.getDisplayMedia({ video: true, audio: true });
        this.assertStartCurrent(generation, tabStream);
        this.streams.push(tabStream);
        for (const track of tabStream.getVideoTracks()) track.stop();
        if (tabStream.getAudioTracks().length === 0) {
          throw new RecordingError(
            "No tab audio was shared, so nothing was recorded. Choose a browser tab and enable “Share tab audio” in the browser dialog.",
            "no-tab-audio",
          );
        }
        this.listenForEndedTracks(tabStream);
      }

      if (options.source === "microphone" || options.includeMicrophone) {
        if (typeof mediaDevices.getUserMedia !== "function") {
          if (options.source === "microphone") {
            throw new RecordingError(
              "This browser does not offer microphone capture. Upload an audio file instead.",
              "unsupported",
            );
          }
          warning = "Microphone capture is unavailable. Recording tab audio only.";
        } else {
          try {
            microphoneStream = await mediaDevices.getUserMedia({
              video: false,
              audio: { echoCancellation: true, noiseSuppression: true },
            });
            this.assertStartCurrent(generation, microphoneStream);
            this.streams.push(microphoneStream);
            this.listenForEndedTracks(microphoneStream);
          } catch (error) {
            if (options.source === "microphone") throw error;
            warning = "Microphone permission was not granted. Recording tab audio only.";
          }
        }
      }

      if (
        tabStream &&
        microphoneStream &&
        !(this.dependencies.AudioContextCtor ?? globalThis.AudioContext)
      ) {
        warning = "This browser cannot mix the two sources. Recording tab audio only.";
      }
      const outputStream = this.createOutputStream(tabStream, microphoneStream);
      const recorder = new MediaRecorderCtor(outputStream, {
        mimeType,
        audioBitsPerSecond: RECORDING_AUDIO_BIT_RATE,
      });
      this.recorder = recorder;
      this.completion = new Promise<RecordingResult>((resolve) => {
        this.resolveCompletion = resolve;
      });

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.chunks.push(event.data);
          this.bytes += event.data.size;
          this.emitUpdate();
        }
        if (
          this.maxBytes !== null &&
          this.bytes >= this.maxBytes &&
          !this.stopRequested &&
          (this.status === "recording" || this.status === "paused")
        ) {
          queueMicrotask(() => void this.stop("size-limit"));
        }
      };
      recorder.onerror = () => {
        this.recorderError = new RecordingError(
          "The browser recorder failed. Any audio already captured is preserved below for review or download.",
          "recorder-error",
        );
        void this.stop("recorder-error");
      };
      recorder.onstop = () => this.finishStop();

      this.startedAt = this.now();
      this.status = "recording";
      recorder.start(RECORDING_CHUNK_MS);
      this.emitUpdate();
      return { warning };
    } catch (error) {
      if (generation === this.generation) {
        this.cleanupMedia();
        this.status = "idle";
        this.startedAt = null;
        this.emitUpdate();
      }
      throw this.normalizeStartError(error, options.source);
    }
  }

  pause(): void {
    if (this.status !== "recording" || !this.recorder) return;
    this.elapsedBeforeRun = this.getElapsedMs();
    this.startedAt = null;
    this.recorder.pause();
    this.status = "paused";
    this.emitUpdate();
  }

  resume(): void {
    if (this.status !== "paused" || !this.recorder) return;
    this.startedAt = this.now();
    this.recorder.resume();
    this.status = "recording";
    this.emitUpdate();
  }

  async stop(reason: RecordingStopReason = "user"): Promise<RecordingResult> {
    if (this.result) return this.result;
    if (!this.completion || !this.recorder) {
      throw new RecordingError("There is no recording to stop.", "recorder-error");
    }
    if (!this.stopRequested) {
      this.stopReason = reason;
      this.stopRequested = true;
      if (this.recorder.state !== "inactive") {
        try {
          this.recorder.stop();
        } catch {
          this.finishStop();
        }
      }
    }
    return this.completion;
  }

  dispose(): void {
    this.generation += 1;
    this.stopRequested = true;
    if (this.recorder && this.recorder.state !== "inactive") {
      try {
        this.recorder.stop();
      } catch {
        this.recorder = null;
      }
    }
    if (this.recorder) {
      this.recorder.ondataavailable = null;
      this.recorder.onerror = null;
      this.recorder.onstop = null;
    }
    this.cleanupMedia();
    this.status = "idle";
    this.startedAt = null;
  }

  private createOutputStream(
    tabStream: MediaStream | null,
    microphoneStream: MediaStream | null,
  ): MediaStream {
    if (!tabStream || !microphoneStream) {
      return (tabStream ?? microphoneStream) as MediaStream;
    }

    const AudioContextCtor = this.dependencies.AudioContextCtor ?? globalThis.AudioContext;
    if (!AudioContextCtor) {
      for (const track of microphoneStream.getTracks()) track.stop();
      this.streams = this.streams.filter((stream) => stream !== microphoneStream);
      return tabStream;
    }

    this.audioContext = new AudioContextCtor();
    const destination = this.audioContext.createMediaStreamDestination();
    this.audioContext.createMediaStreamSource(tabStream).connect(destination);
    this.audioContext.createMediaStreamSource(microphoneStream).connect(destination);
    this.streams.push(destination.stream);
    return destination.stream;
  }

  private listenForEndedTracks(stream: MediaStream): void {
    for (const track of stream.getAudioTracks()) {
      const listener = () => {
        if (!this.stopRequested && (this.status === "recording" || this.status === "paused")) {
          void this.stop("share-ended");
        }
      };
      track.addEventListener("ended", listener);
      this.endedListeners.push({ track, listener });
    }
  }

  private finishStop(): void {
    if (this.result) return;
    const elapsedMs = this.getElapsedMs();
    const mimeType = baseRecordingMimeType(this.recorder?.mimeType || this.mimeType || "audio/webm");
    const blob = new Blob(this.chunks, { type: mimeType });
    this.bytes = blob.size;
    this.status = "stopped";
    this.startedAt = null;
    const result: RecordingResult = {
      blob,
      bytes: blob.size,
      elapsedMs,
      mimeType,
      reason: this.stopReason,
      error: this.recorderError,
    };
    this.result = result;
    this.cleanupMedia();
    this.resolveCompletion?.(result);
    this.emitUpdate();
    this.onComplete?.(result);
  }

  private cleanupMedia(): void {
    for (const { track, listener } of this.endedListeners) {
      track.removeEventListener("ended", listener);
    }
    this.endedListeners = [];
    for (const stream of this.streams) {
      for (const track of stream.getTracks()) {
        if (track.readyState !== "ended") track.stop();
      }
    }
    this.streams = [];
    if (this.audioContext) void this.audioContext.close().catch(() => undefined);
    this.audioContext = null;
  }

  private resetForStart(mimeType: string, maxBytes: number | null): void {
    this.chunks = [];
    this.bytes = 0;
    this.elapsedBeforeRun = 0;
    this.startedAt = null;
    this.mimeType = mimeType;
    this.maxBytes = maxBytes;
    this.stopReason = "user";
    this.stopRequested = false;
    this.recorderError = null;
    this.completion = null;
    this.resolveCompletion = null;
    this.result = null;
  }

  private getElapsedMs(): number {
    return this.elapsedBeforeRun + (this.startedAt === null ? 0 : Math.max(0, this.now() - this.startedAt));
  }

  private emitUpdate(): void {
    this.onUpdate?.(this.getSnapshot());
  }

  private assertStartCurrent(generation: number, lateStream: MediaStream): void {
    if (generation === this.generation) return;
    for (const track of lateStream.getTracks()) {
      if (track.readyState !== "ended") track.stop();
    }
    throw new RecordingError("Recording was cancelled before it started.", "recorder-error");
  }

  private normalizeStartError(error: unknown, source: RecordingSource): Error {
    if (error instanceof RecordingError) return error;
    if (error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError")) {
      return new RecordingError(
        source === "tab"
          ? "Tab sharing was cancelled or denied. Nothing is recording. Choose a browser tab and enable “Share tab audio”, then try again."
          : "Microphone access was cancelled or denied. Nothing is recording. Allow microphone access or upload a file instead.",
        "permission-denied",
      );
    }
    if (error instanceof DOMException && (error.name === "NotFoundError" || error.name === "OverconstrainedError")) {
      return new RecordingError("No usable audio input was found. Nothing is recording.", "permission-denied");
    }
    return new RecordingError(
      error instanceof Error && error.message
        ? `Recording could not start: ${error.message}`
        : "Recording could not start. Nothing is recording.",
      "recorder-error",
    );
  }
}
