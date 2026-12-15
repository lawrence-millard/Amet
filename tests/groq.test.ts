// ─── Groq transcription tests — mocked HTTP, plus one database-backed retry ──
//
// Run: npx tsx --test tests/groq.test.ts
// The HTTP tests need no network and no credentials; the last test needs
// DATABASE_URL with migrations applied and is skipped without it.

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Fixture key for the mocked requests, and no in-process worker competing for
// the job in the database test.
process.env.GROQ_API_KEY = "test-groq-key";
process.env.CRON_SECRET = "test-cron-secret";
process.env.FAKE_SERVICES = "true";

// Imported lazily: these tests compile to CJS (no "type": "module"), where a
// top-level await is not available.
async function groqService() {
  const { GroqTranscriptionService } = await import("../lib/services/transcription.groq.ts");
  return new GroqTranscriptionService();
}

const VERBOSE_JSON = {
  task: "transcribe",
  language: "en",
  duration: 5.4,
  text: " Hello there. We should ship on Friday. ".trim(),
  segments: [
    { id: 0, start: 0, end: 2.5, text: " Hello there. ", no_speech_prob: 0.01 },
    { id: 1, start: 2.5, end: 5.4, text: " We should ship on Friday.  ", no_speech_prob: 0.02 },
  ],
};

interface Captured {
  url: string;
  init: RequestInit;
}

function installFetch(respond: () => Response): { captured: Captured[]; restore: () => void } {
  const original = globalThis.fetch;
  const captured: Captured[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    captured.push({ url: String(input), init: init ?? {} });
    return respond();
  }) as typeof fetch;
  return {
    captured,
    restore: () => {
      globalThis.fetch = original;
    },
  };
}

async function audioFixture(name: string): Promise<{ dir: string; path: string }> {
  const dir = await mkdtemp(join(tmpdir(), "amet-groq-"));
  const path = join(dir, name);
  await writeFile(path, Buffer.alloc(4096, 7));
  return { dir, path };
}

test("groq: verbose_json segments map to transcript segments", async () => {
  const { dir, path } = await audioFixture("sample.mp3");
  const mock = installFetch(() => Response.json(VERBOSE_JSON));
  try {
    const service = await groqService();
    const externalId = await service.submit(path, "en");
    const result = await service.poll(externalId);

    assert.ok(result, "poll should resolve a transcript");
    assert.equal(result.language, "en");
    assert.equal(result.durationSeconds, 5.4);
    assert.equal(result.segments.length, 2);
    assert.deepEqual(result.segments, [
      {
        speakerLabel: "Speaker 1",
        startTimeSeconds: 0,
        endTimeSeconds: 2.5,
        text: "Hello there.",
      },
      {
        speakerLabel: "Speaker 1",
        startTimeSeconds: 2.5,
        endTimeSeconds: 5.4,
        text: "We should ship on Friday.",
      },
    ]);

    assert.equal(mock.captured.length, 1);
    const { url, init } = mock.captured[0];
    assert.equal(url, "https://api.groq.com/openai/v1/audio/transcriptions");
    assert.equal(init.method, "POST");
    assert.equal(
      (init.headers as Record<string, string>).Authorization,
      "Bearer test-groq-key",
    );

    const form = init.body as FormData;
    assert.equal(form.get("model"), "whisper-large-v3-turbo");
    assert.equal(form.get("response_format"), "verbose_json");
    assert.equal(form.get("language"), "en");
    const file = form.get("file") as File;
    assert.equal(file.name, "sample.mp3");
    assert.equal(file.size, 4096);
  } finally {
    mock.restore();
    await rm(dir, { recursive: true, force: true });
  }
});

test("groq: an HTTP error throws instead of fabricating a transcript", async () => {
  const { dir, path } = await audioFixture("sample.wav");
  const mock = installFetch(
    () =>
      new Response(JSON.stringify({ error: { message: "invalid_api_key" } }), {
        status: 401,
        headers: { "content-type": "application/json" },
      }),
  );
  try {
    const service = await groqService();
    const externalId = await service.submit(path, "en");
    await assert.rejects(service.poll(externalId), /Groq transcription failed \(401\)/);
  } finally {
    mock.restore();
    await rm(dir, { recursive: true, force: true });
  }
});

test("groq: missing audio fails loudly rather than returning empty segments", async () => {
  const mock = installFetch(() => Response.json(VERBOSE_JSON));
  try {
    const service = await groqService();
    const externalId = await service.submit("/tmp/does-not-exist-amet.mp3", "en");
    await assert.rejects(service.poll(externalId), /could not read audio/);
    assert.equal(mock.captured.length, 0);
  } finally {
    mock.restore();
  }
});

test("groq: the request timeout shrinks to the invocation budget", async () => {
  const { resolveTimeoutMs } = await import("../lib/services/transcription.groq.ts");
  const budget = await import("../lib/services/budget.ts");

  try {
    budget.clearBudget();
    process.env.GROQ_TIMEOUT_MS = "120000";
    assert.equal(resolveTimeoutMs(), 50_000, "never above the function limit");

    budget.startBudget(20_000);
    const shrunk = resolveTimeoutMs();
    assert.ok(shrunk > 5_000 && shrunk <= 15_000, `expected 5-15s, got ${shrunk}`);

    budget.startBudget(2_000);
    assert.equal(resolveTimeoutMs(), 5_000, "floored so a call can still be attempted");

    budget.clearBudget();
    process.env.GROQ_TIMEOUT_MS = "";
    assert.equal(resolveTimeoutMs(), 45_000, "unbudgeted default");

    budget.startBudget(20_000);
    budget.startBudget(60_000);
    const tightened = resolveTimeoutMs();
    assert.ok(tightened <= 15_000, "a second budget never extends the first");

    budget.clearBudget();
    assert.equal(resolveTimeoutMs(), 45_000, "clearing restores the default");
  } finally {
    budget.clearBudget();
    delete process.env.GROQ_TIMEOUT_MS;
  }
});

test("groq: a 413 response carries the re-encode guidance", async () => {
  const { dir, path } = await audioFixture("sample.mp3");
  const mock = installFetch(
    () =>
      new Response('{"error":{"message":"audio file too large"}}', {
        status: 413,
        headers: { "content-type": "application/json" },
      }),
  );
  try {
    const service = await groqService();
    const externalId = await service.submit(path, "en");
    await assert.rejects(
      service.poll(externalId),
      /Groq transcription failed \(413\)[\s\S]*per-request limit[\s\S]*Re-encode/,
    );
  } finally {
    mock.restore();
    await rm(dir, { recursive: true, force: true });
  }
});

test("groq: an over-limit audio fails before any request, with re-encode guidance", async () => {
  process.env.GROQ_MAX_FILE_MB = "1";
  const dir = await mkdtemp(join(tmpdir(), "amet-groq-"));
  const path = join(dir, "big.mp3");
  await writeFile(path, Buffer.alloc(1024 * 1024 + 1, 7));
  const mock = installFetch(() => Response.json(VERBOSE_JSON));
  try {
    const service = await groqService();
    const externalId = await service.submit(path, "en");
    await assert.rejects(
      service.poll(externalId),
      /over the 1\.0 MB per-request transcription limit[\s\S]*Re-encode/,
    );
    assert.equal(
      mock.captured.length,
      0,
      "an over-limit file must not reach the transcription API",
    );
  } finally {
    delete process.env.GROQ_MAX_FILE_MB;
    mock.restore();
    await rm(dir, { recursive: true, force: true });
  }
});

// ─── Database-backed: a Groq failure leaves a retryable job ─────────────────

const connectionString = process.env.DATABASE_URL;
const skipDb = !connectionString;

test("groq: a failed transcription leaves the job retryable, no segments", { skip: skipDb }, async () => {
  const { db, schema } = await import("../db/index.ts");
  const { eq } = await import("drizzle-orm");
  const { enableFakeServices, setTranscriptionService } = await import("../lib/services/index.ts");
  const { processNextJob } = await import("../lib/services/pipeline.ts");

  enableFakeServices();
  setTranscriptionService(await groqService());

  const { dir, path } = await audioFixture("broken.mp3");
  const mock = installFetch(() =>
    new Response('{"error":{"message":"audio file too large"}}', { status: 413 }),
  );

  const [user] = await db
    .insert(schema.users)
    .values({ clerkId: `groq-retry-${Date.now()}`, email: "groq-retry@test.example.com" })
    .returning();
  const [meeting] = await db
    .insert(schema.meetings)
    .values({
      userId: user.id,
      title: "Groq retry",
      sourceType: "upload",
      audioR2Key: path,
      status: "uploaded",
    })
    .returning();
  const [job] = await db
    .insert(schema.processingJobs)
    .values({ meetingId: meeting.id, jobType: "transcription", status: "pending" })
    .returning();

  try {
    const result = await processNextJob(meeting.id);
    assert.equal(result?.status, "pending", "a failed transcription must stay retryable");
    assert.equal(result?.attempt, 2);
    assert.match(result?.lastError ?? "", /Groq transcription failed \(413\)/);

    const stored = await db.query.processingJobs.findFirst({
      where: (j, { eq: e }) => e(j.id, job.id),
    });
    assert.equal(stored?.status, "pending");
    assert.equal(stored?.attempt, 2);

    const segments = await db.query.transcriptSegments.findMany({
      where: (s, { eq: e }) => e(s.meetingId, meeting.id),
    });
    assert.equal(segments.length, 0, "no transcript may be stored for a failed call");
  } finally {
    mock.restore();
    await rm(dir, { recursive: true, force: true });
    await db.delete(schema.transcriptSegments).where(eq(schema.transcriptSegments.meetingId, meeting.id));
    await db.delete(schema.processingJobs).where(eq(schema.processingJobs.meetingId, meeting.id));
    await db.delete(schema.meetings).where(eq(schema.meetings.id, meeting.id));
    await db.delete(schema.users).where(eq(schema.users.id, user.id));
  }
});
