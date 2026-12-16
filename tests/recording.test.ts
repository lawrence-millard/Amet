import test from "node:test";
import assert from "node:assert/strict";

import {
  BrowserAudioRecorder,
  RecordingError,
  baseRecordingMimeType,
  formatRecordingTime,
  selectRecordingMimeType,
} from "../lib/recording.ts";

class MockTrack {
  readyState: MediaStreamTrack["readyState"] = "live";
  stopCalls = 0;
  private listeners = new Map<string, Set<() => void>>();

  constructor(readonly kind: "audio" | "video") {}

  addEventListener(name: string, listener: () => void): void {
    const listeners = this.listeners.get(name) ?? new Set();
    listeners.add(listener);
    this.listeners.set(name, listeners);
  }

  removeEventListener(name: string, listener: () => void): void {
    this.listeners.get(name)?.delete(listener);
  }

  stop(): void {
    this.stopCalls += 1;
    this.readyState = "ended";
  }

  end(): void {
    this.readyState = "ended";
    for (const listener of this.listeners.get("ended") ?? []) listener();
  }
}

class MockStream {
  constructor(readonly tracks: MockTrack[]) {}
  getTracks(): MockTrack[] { return this.tracks; }
  getAudioTracks(): MockTrack[] { return this.tracks.filter((track) => track.kind === "audio"); }
  getVideoTracks(): MockTrack[] { return this.tracks.filter((track) => track.kind === "video"); }
}

class MockMediaRecorder {
  static supported = new Set(["audio/webm;codecs=opus", "audio/webm"]);
  static instances: MockMediaRecorder[] = [];
  static nextFinalChunk = 0;

  static isTypeSupported(type: string): boolean { return this.supported.has(type); }

  state: MediaRecorder["state"] = "inactive";
  readonly mimeType: string;
  readonly options?: MediaRecorderOptions;
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onerror: (() => void) | null = null;
  onstop: (() => void) | null = null;

  constructor(readonly stream: MediaStream, options?: MediaRecorderOptions) {
    this.mimeType = options?.mimeType ?? "audio/webm";
    this.options = options;
    MockMediaRecorder.instances.push(this);
  }

  start(): void { this.state = "recording"; }
  pause(): void { this.state = "paused"; }
  resume(): void { this.state = "recording"; }

  stop(): void {
    this.state = "inactive";
    queueMicrotask(() => {
      if (MockMediaRecorder.nextFinalChunk > 0) this.emit(MockMediaRecorder.nextFinalChunk);
      this.onstop?.();
    });
  }

  emit(bytes: number): void {
    this.ondataavailable?.({ data: new Blob([new Uint8Array(bytes)]) });
  }

  fail(finalBytes = 5): void {
    this.state = "inactive";
    queueMicrotask(() => {
      this.onerror?.();
      this.emit(finalBytes);
      this.onstop?.();
    });
  }
}

class MockAudioContext {
  static instances: MockAudioContext[] = [];
  readonly destinationStream = new MockStream([new MockTrack("audio")]);
  sources: MediaStream[] = [];
  closed = false;

  constructor() { MockAudioContext.instances.push(this); }

  createMediaStreamDestination(): { stream: MediaStream } {
    return { stream: this.destinationStream as unknown as MediaStream };
  }

  createMediaStreamSource(stream: MediaStream): { connect: (destination: unknown) => void } {
    this.sources.push(stream);
    return { connect: () => undefined };
  }

  async close(): Promise<void> { this.closed = true; }
}

function stream(audio = true, video = false): { stream: MediaStream; tracks: MockTrack[] } {
  const tracks = [
    ...(audio ? [new MockTrack("audio")] : []),
    ...(video ? [new MockTrack("video")] : []),
  ];
  return { stream: new MockStream(tracks) as unknown as MediaStream, tracks };
}

function resetRecorderMocks(): void {
  MockMediaRecorder.supported = new Set(["audio/webm;codecs=opus", "audio/webm"]);
  MockMediaRecorder.instances = [];
  MockMediaRecorder.nextFinalChunk = 0;
  MockAudioContext.instances = [];
}

function latestRecorder(): MockMediaRecorder {
  const recorder = MockMediaRecorder.instances.at(-1);
  assert.ok(recorder);
  return recorder;
}

test("recording: MIME fallback produces an upload-compatible base type and timer", () => {
  resetRecorderMocks();
  MockMediaRecorder.supported = new Set(["audio/ogg;codecs=opus"]);
  assert.equal(selectRecordingMimeType(MockMediaRecorder as unknown as typeof MediaRecorder), "audio/ogg;codecs=opus");
  assert.equal(baseRecordingMimeType("audio/ogg;codecs=opus"), "audio/ogg");
  assert.equal(baseRecordingMimeType("audio/webm;codecs=opus"), "audio/webm");
  assert.equal(formatRecordingTime(0), "00:00");
  assert.equal(formatRecordingTime(65_999), "01:05");
  assert.equal(formatRecordingTime(3_661_000), "1:01:01");
});

test("recording: permission denial never enters a recording state", async () => {
  resetRecorderMocks();
  const recorder = new BrowserAudioRecorder({
    mediaDevices: {
      getDisplayMedia: async () => { throw new DOMException("Denied", "NotAllowedError"); },
    } as unknown as MediaDevices,
    MediaRecorderCtor: MockMediaRecorder as unknown as typeof MediaRecorder,
  });

  await assert.rejects(
    recorder.start({ source: "tab", includeMicrophone: false, maxBytes: 1024 }),
    (error: unknown) => error instanceof RecordingError && error.code === "permission-denied",
  );
  assert.equal(recorder.getSnapshot().status, "idle");
  assert.equal(recorder.getSnapshot().bytes, 0);
  assert.equal(MockMediaRecorder.instances.length, 0);
});

test("recording: a share without tab audio stops every acquired track", async () => {
  resetRecorderMocks();
  const shared = stream(false, true);
  const recorder = new BrowserAudioRecorder({
    mediaDevices: { getDisplayMedia: async () => shared.stream } as unknown as MediaDevices,
    MediaRecorderCtor: MockMediaRecorder as unknown as typeof MediaRecorder,
  });

  await assert.rejects(
    recorder.start({ source: "tab", includeMicrophone: false, maxBytes: 1024 }),
    (error: unknown) => error instanceof RecordingError && error.code === "no-tab-audio",
  );
  assert.ok(shared.tracks.every((track) => track.readyState === "ended"));
  assert.equal(recorder.getSnapshot().status, "idle");
});

test("recording: unsupported MIME types fail before asking for permission", async () => {
  resetRecorderMocks();
  MockMediaRecorder.supported = new Set();
  let permissionRequests = 0;
  const recorder = new BrowserAudioRecorder({
    mediaDevices: {
      getDisplayMedia: async () => { permissionRequests += 1; return stream(true, true).stream; },
    } as unknown as MediaDevices,
    MediaRecorderCtor: MockMediaRecorder as unknown as typeof MediaRecorder,
  });

  await assert.rejects(
    recorder.start({ source: "tab", includeMicrophone: false, maxBytes: 1024 }),
    (error: unknown) => error instanceof RecordingError && error.code === "unsupported",
  );
  assert.equal(permissionRequests, 0);
});

test("recording: microphone-only pause/resume excludes paused time and cleans tracks", async () => {
  resetRecorderMocks();
  let now = 0;
  const microphone = stream(true);
  const recorder = new BrowserAudioRecorder({
    mediaDevices: { getUserMedia: async () => microphone.stream } as unknown as MediaDevices,
    MediaRecorderCtor: MockMediaRecorder as unknown as typeof MediaRecorder,
    now: () => now,
  });

  await recorder.start({ source: "microphone", includeMicrophone: true, maxBytes: 1024 });
  now = 1_250;
  latestRecorder().emit(4);
  recorder.pause();
  assert.equal(recorder.getSnapshot().status, "paused");
  assert.equal(recorder.getSnapshot().elapsedMs, 1_250);
  now = 5_000;
  recorder.resume();
  now = 6_500;
  const result = await recorder.stop();

  assert.equal(result.elapsedMs, 2_750);
  assert.equal(result.bytes, 4);
  assert.equal(result.mimeType, "audio/webm");
  assert.equal(result.blob.type, "audio/webm");
  assert.equal(result.reason, "user");
  assert.equal(latestRecorder().options?.audioBitsPerSecond, 64_000);
  assert.ok(microphone.tracks.every((track) => track.readyState === "ended"));
});

test("recording: tab video is discarded and optional mic denial continues tab-only", async () => {
  resetRecorderMocks();
  const shared = stream(true, true);
  let microphoneRequests = 0;
  const recorder = new BrowserAudioRecorder({
    mediaDevices: {
      getDisplayMedia: async () => shared.stream,
      getUserMedia: async () => {
        microphoneRequests += 1;
        throw new DOMException("Denied", "NotAllowedError");
      },
    } as unknown as MediaDevices,
    MediaRecorderCtor: MockMediaRecorder as unknown as typeof MediaRecorder,
  });

  const started = await recorder.start({ source: "tab", includeMicrophone: true, maxBytes: 1024 });
  assert.match(started.warning ?? "", /tab audio only/i);
  assert.equal(microphoneRequests, 1);
  assert.ok(shared.tracks.filter((track) => track.kind === "video").every((track) => track.stopCalls === 1));
  assert.equal(MockAudioContext.instances.length, 0);
  latestRecorder().emit(8);
  const result = await recorder.stop();
  assert.equal(result.bytes, 8);
  assert.ok(shared.tracks.every((track) => track.readyState === "ended"));
});

test("recording: tab and microphone streams are mixed locally without playback", async () => {
  resetRecorderMocks();
  const shared = stream(true, true);
  const microphone = stream(true);
  const recorder = new BrowserAudioRecorder({
    mediaDevices: {
      getDisplayMedia: async () => shared.stream,
      getUserMedia: async () => microphone.stream,
    } as unknown as MediaDevices,
    MediaRecorderCtor: MockMediaRecorder as unknown as typeof MediaRecorder,
    AudioContextCtor: MockAudioContext as unknown as typeof AudioContext,
  });

  await recorder.start({ source: "tab", includeMicrophone: true, maxBytes: 1024 });
  assert.equal(MockAudioContext.instances.length, 1);
  assert.deepEqual(MockAudioContext.instances[0].sources, [shared.stream, microphone.stream]);
  assert.equal(latestRecorder().stream, MockAudioContext.instances[0].destinationStream);
  await recorder.stop();
  assert.equal(MockAudioContext.instances[0].closed, true);
  assert.ok([...shared.tracks, ...microphone.tracks].every((track) => track.readyState === "ended"));
});

test("recording: ending tab share finishes and preserves captured audio", async () => {
  resetRecorderMocks();
  const shared = stream(true, true);
  const recorder = new BrowserAudioRecorder({
    mediaDevices: { getDisplayMedia: async () => shared.stream } as unknown as MediaDevices,
    MediaRecorderCtor: MockMediaRecorder as unknown as typeof MediaRecorder,
  });
  await recorder.start({ source: "tab", includeMicrophone: false, maxBytes: 1024 });
  latestRecorder().emit(11);
  shared.tracks[0].end();
  const result = await recorder.stop();
  assert.equal(result.reason, "share-ended");
  assert.equal(result.bytes, 11);
  assert.ok(shared.tracks.every((track) => track.readyState === "ended"));
});

test("recording: recorder errors preserve prior and final chunks in browser event order", async () => {
  resetRecorderMocks();
  const shared = stream(true, true);
  const recorder = new BrowserAudioRecorder({
    mediaDevices: { getDisplayMedia: async () => shared.stream } as unknown as MediaDevices,
    MediaRecorderCtor: MockMediaRecorder as unknown as typeof MediaRecorder,
  });
  await recorder.start({ source: "tab", includeMicrophone: false, maxBytes: 1024 });
  latestRecorder().emit(7);
  latestRecorder().fail();
  await Promise.resolve();
  const result = await recorder.stop();
  assert.equal(result.reason, "recorder-error");
  assert.equal(result.bytes, 12);
  assert.ok(result.error);
  assert.ok(shared.tracks.every((track) => track.readyState === "ended"));
});

test("recording: an error before the first periodic chunk still preserves the final chunk", async () => {
  resetRecorderMocks();
  const shared = stream(true, true);
  const recorder = new BrowserAudioRecorder({
    mediaDevices: { getDisplayMedia: async () => shared.stream } as unknown as MediaDevices,
    MediaRecorderCtor: MockMediaRecorder as unknown as typeof MediaRecorder,
  });
  await recorder.start({ source: "tab", includeMicrophone: false, maxBytes: 1024 });
  latestRecorder().fail(6);
  await Promise.resolve();
  const result = await recorder.stop();
  assert.equal(result.reason, "recorder-error");
  assert.equal(result.bytes, 6);
  assert.equal(result.blob.size, 6);
});

test("recording: reaching the size cap stops without discarding an oversize blob", async () => {
  resetRecorderMocks();
  const shared = stream(true, true);
  const recorder = new BrowserAudioRecorder({
    mediaDevices: { getDisplayMedia: async () => shared.stream } as unknown as MediaDevices,
    MediaRecorderCtor: MockMediaRecorder as unknown as typeof MediaRecorder,
  });
  await recorder.start({ source: "tab", includeMicrophone: false, maxBytes: 4 });
  latestRecorder().emit(5);
  await Promise.resolve();
  const result = await recorder.stop();
  assert.equal(result.reason, "size-limit");
  assert.equal(result.bytes, 5);
  assert.equal(result.blob.size, 5);
});

test("recording: disposal during page teardown stops active tracks", async () => {
  resetRecorderMocks();
  const shared = stream(true, true);
  const recorder = new BrowserAudioRecorder({
    mediaDevices: { getDisplayMedia: async () => shared.stream } as unknown as MediaDevices,
    MediaRecorderCtor: MockMediaRecorder as unknown as typeof MediaRecorder,
  });
  await recorder.start({ source: "tab", includeMicrophone: false, maxBytes: 1024 });
  recorder.dispose();
  assert.equal(recorder.getSnapshot().status, "idle");
  assert.ok(shared.tracks.every((track) => track.readyState === "ended"));
});

test("recording: disposal before a deferred permission resolves stops late tracks without restarting", async () => {
  resetRecorderMocks();
  let resolvePermission!: (stream: MediaStream) => void;
  const recorder = new BrowserAudioRecorder({
    mediaDevices: {
      getUserMedia: () => new Promise<MediaStream>((resolve) => { resolvePermission = resolve; }),
    } as unknown as MediaDevices,
    MediaRecorderCtor: MockMediaRecorder as unknown as typeof MediaRecorder,
  });

  const starting = recorder.start({ source: "microphone", includeMicrophone: true, maxBytes: 1024 });
  recorder.dispose();
  const lateMicrophone = stream(true);
  resolvePermission(lateMicrophone.stream);

  await assert.rejects(starting, /cancelled before it started/);
  assert.ok(lateMicrophone.tracks.every((track) => track.readyState === "ended"));
  assert.equal(MockMediaRecorder.instances.length, 0);
  assert.equal(recorder.getSnapshot().status, "idle");
});
