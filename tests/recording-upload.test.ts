import test from "node:test";
import assert from "node:assert/strict";

import { RecordingUploadError, uploadRecordedAudio } from "../lib/recording-upload.ts";

class MockXhr {
  static instances: MockXhr[] = [];
  static failNext = false;

  readonly upload = new EventTarget();
  private events = new EventTarget();
  status = 204;
  method = "";
  url = "";
  body: unknown;
  headers: Record<string, string> = {};

  constructor() { MockXhr.instances.push(this); }

  addEventListener(name: string, listener: EventListenerOrEventListenerObject): void {
    this.events.addEventListener(name, listener);
  }

  open(method: string, url: string): void {
    this.method = method;
    this.url = url;
  }

  setRequestHeader(name: string, value: string): void { this.headers[name] = value; }

  send(body: unknown): void {
    this.body = body;
    queueMicrotask(() => {
      if (MockXhr.failNext) {
        MockXhr.failNext = false;
        this.events.dispatchEvent(new Event("error"));
        return;
      }
      const progress = new Event("progress") as Event & { lengthComputable: boolean; loaded: number; total: number };
      Object.assign(progress, { lengthComputable: true, loaded: 4, total: 4 });
      this.upload.dispatchEvent(progress);
      this.events.dispatchEvent(new Event("load"));
    });
  }
}

function resetXhr(): void {
  MockXhr.instances = [];
  MockXhr.failNext = false;
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

test("recording upload: a WebM file follows create, presigned PUT, then commit", async () => {
  resetXhr();
  const calls: string[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push(`${init?.method ?? "GET"} ${url}`);
    if (url === "/api/meetings") {
      const body = JSON.parse(String(init?.body));
      assert.equal(body.sourceType, "upload");
      assert.equal(body.contentType, "audio/webm");
      assert.equal(body.size, 4);
      assert.equal(body.title, "Owned test meeting");
      return json({ ok: true, meeting: { id: "meeting-1" }, uploadUrl: "https://storage.test/upload" });
    }
    if (url === "/api/meetings/meeting-1/commit") return json({ ok: true });
    throw new Error(`Unexpected fetch: ${url}`);
  };
  const stages: string[] = [];
  const progress: number[] = [];
  const file = new File([new Uint8Array(4)], "recording.webm", { type: "audio/webm" });

  const result = await uploadRecordedAudio({
    file,
    title: "Owned test meeting",
    language: "en",
    fetchImpl,
    xhrFactory: () => new MockXhr() as unknown as XMLHttpRequest,
    onStage: (stage) => stages.push(stage),
    onProgress: (value) => progress.push(value),
  });

  assert.deepEqual(result, { meetingId: "meeting-1" });
  assert.deepEqual(calls, ["POST /api/meetings", "POST /api/meetings/meeting-1/commit"]);
  assert.equal(MockXhr.instances.length, 1);
  assert.equal(MockXhr.instances[0].method, "PUT");
  assert.equal(MockXhr.instances[0].url, "https://storage.test/upload");
  assert.equal(MockXhr.instances[0].headers["Content-Type"], "audio/webm");
  assert.equal(MockXhr.instances[0].body, file);
  assert.deepEqual(stages, ["creating", "uploading", "committing"]);
  assert.deepEqual(progress, [0, 100]);
});

test("recording upload: a failed PUT preserves the meeting ID for a same-meeting retry", async () => {
  resetXhr();
  MockXhr.failNext = true;
  const file = new File([new Uint8Array(4)], "recording.webm", { type: "audio/webm" });
  const createFetch: typeof fetch = async () => json({ ok: true, meeting: { id: "meeting-retry" }, uploadUrl: "https://storage.test/first" });

  await assert.rejects(
    uploadRecordedAudio({
      file,
      title: "Retry meeting",
      language: "en",
      fetchImpl: createFetch,
      xhrFactory: () => new MockXhr() as unknown as XMLHttpRequest,
    }),
    (error: unknown) => error instanceof RecordingUploadError && error.meetingId === "meeting-retry",
  );

  const retryCalls: string[] = [];
  const retryFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    retryCalls.push(`${init?.method} ${url}`);
    if (url === "/api/meetings/meeting-retry") return json({ ok: true });
    if (url === "/api/meetings/meeting-retry/upload-url") return json({ ok: true, uploadUrl: "https://storage.test/second" });
    if (url === "/api/meetings/meeting-retry/commit") return json({ ok: true });
    throw new Error(`Unexpected retry fetch: ${url}`);
  };
  const result = await uploadRecordedAudio({
    file,
    title: "Retry meeting",
    language: "en",
    resumeId: "meeting-retry",
    fetchImpl: retryFetch,
    xhrFactory: () => new MockXhr() as unknown as XMLHttpRequest,
  });

  assert.deepEqual(result, { meetingId: "meeting-retry" });
  assert.deepEqual(retryCalls, [
    "PATCH /api/meetings/meeting-retry",
    "POST /api/meetings/meeting-retry/upload-url",
    "POST /api/meetings/meeting-retry/commit",
  ]);
  assert.equal(MockXhr.instances.at(-1)?.url, "https://storage.test/second");
});

test("recording upload: fake development storage follows the existing no-PUT path", async () => {
  resetXhr();
  const calls: string[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    calls.push(`${init?.method} ${String(input)}`);
    return json({ ok: true, meeting: { id: "fake-meeting" }, uploadUrl: "fake-upload://audio" });
  };
  const file = new File([new Uint8Array(4)], "recording.webm", { type: "audio/webm" });
  const result = await uploadRecordedAudio({
    file,
    title: "Local fake meeting",
    language: "en",
    fetchImpl,
    xhrFactory: () => new MockXhr() as unknown as XMLHttpRequest,
  });
  assert.deepEqual(result, { meetingId: "fake-meeting" });
  assert.equal(calls.length, 1);
  assert.equal(MockXhr.instances.length, 0);
});
