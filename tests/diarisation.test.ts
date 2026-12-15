// ─── Speaker diarisation tests ──────────────────────────────────────────────
//
// Run: npx tsx --test tests/diarisation.test.ts
// The clustering tests are pure. The last test needs ffmpeg plus the Python
// environment (.venv with faster-whisper and speechbrain) and a Whisper model
// download; it only runs with REAL_DIARISATION=true.

import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  MAX_CLUSTERED_SEGMENTS,
  assignSpeakerLabels,
  clusterVectors,
  cosineDistance,
} from "../lib/services/diarisation.ts";

const DIM = 16;

/** Deterministic pseudo-random unit vector. */
function unitVector(seed: number): number[] {
  let state = seed * 7919 + 1;
  const next = () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
  const raw = Array.from({ length: DIM }, () => next() * 2 - 1);
  const norm = Math.sqrt(raw.reduce((sum, v) => sum + v * v, 0));
  return raw.map((v) => v / norm);
}

/** A voice: a base vector plus a small per-segment jitter. */
function voice(base: number[], jitterSeed: number, jitter = 0.12): number[] {
  const noise = unitVector(jitterSeed).map((v) => v * jitter);
  return base.map((v, i) => v + noise[i]);
}

test("two synthetic voices cluster into Speaker 1 and Speaker 2", () => {
  const alice = unitVector(1);
  const bob = unitVector(2);

  // Alice talks first, then Bob, then they alternate.
  const embeddings = [
    voice(alice, 11),
    voice(alice, 12),
    voice(bob, 21),
    voice(alice, 13),
    voice(bob, 22),
  ];

  assert.deepEqual(assignSpeakerLabels(embeddings), [
    "Speaker 1",
    "Speaker 1",
    "Speaker 2",
    "Speaker 1",
    "Speaker 2",
  ]);
});

test("labels follow first appearance, not cluster size", () => {
  const first = unitVector(3);
  const second = unitVector(4);
  const third = unitVector(5);

  // Speaker 2 and 3 talk more than Speaker 1, who opens the meeting.
  const embeddings = [
    voice(first, 31),
    voice(second, 41),
    voice(second, 42),
    voice(second, 43),
    voice(third, 51),
    voice(third, 52),
    voice(first, 32),
  ];

  assert.deepEqual(assignSpeakerLabels(embeddings), [
    "Speaker 1",
    "Speaker 2",
    "Speaker 2",
    "Speaker 2",
    "Speaker 3",
    "Speaker 3",
    "Speaker 1",
  ]);
});

test("reruns produce identical labels", () => {
  const alice = unitVector(6);
  const bob = unitVector(7);
  const embeddings = [
    voice(alice, 61),
    voice(bob, 71),
    voice(bob, 72),
    voice(alice, 62),
  ];

  const first = assignSpeakerLabels(embeddings);
  const second = assignSpeakerLabels(embeddings.map((e) => [...e]));
  assert.deepEqual(first, second);
  assert.deepEqual(clusterVectors(embeddings, 0.35), clusterVectors(embeddings, 0.35));
});

test("a single voice stays one speaker", () => {
  const solo = unitVector(8);
  const embeddings = Array.from({ length: 6 }, (_, i) => voice(solo, 80 + i, 0.05));

  const labels = assignSpeakerLabels(embeddings);
  assert.equal(new Set(labels).size, 1);
  assert.equal(labels[0], "Speaker 1");
});

test("an empty transcription returns no labels and does not throw", () => {
  assert.deepEqual(assignSpeakerLabels([]), []);
  assert.deepEqual(clusterVectors([], 0.35), []);
  assert.deepEqual(assignSpeakerLabels([null, null]), ["Speaker 1", "Speaker 1"]);
});

test("segments without an embedding inherit the nearest label", () => {
  const alice = unitVector(9);
  const bob = unitVector(10);
  const labels = assignSpeakerLabels([
    voice(alice, 91),
    null,
    voice(bob, 101),
    null,
    null,
  ]);

  assert.deepEqual(labels, [
    "Speaker 1",
    "Speaker 1",
    "Speaker 2",
    "Speaker 2",
    "Speaker 2",
  ]);
});

test("very long transcripts are clustered with bounded work", () => {
  const alice = unitVector(13);
  const bob = unitVector(14);
  // Two hours of speech is well past MAX_CLUSTERED_SEGMENTS, in blocks of
  // consecutive turns per speaker.
  const embeddings: number[][] = [];
  for (let block = 0; block < 400; block++) {
    const base = block % 2 === 0 ? alice : bob;
    for (let line = 0; line < 15; line++) {
      embeddings.push(voice(base, 200 + block * 7 + line, 0.08));
    }
  }
  assert.ok(embeddings.length > MAX_CLUSTERED_SEGMENTS * 2);

  const labels = assignSpeakerLabels(embeddings);
  assert.equal(labels.length, embeddings.length);
  assert.equal(new Set(labels).size, 2);
  assert.equal(labels[0], "Speaker 1");
  // Every block of 15 turns is longer than the sampling stride, so the first
  // sampled segment of each block carries that block's speaker.
  assert.equal(labels[16], "Speaker 2");
  assert.equal(labels[32], "Speaker 1");
});

test("cosine distance separates unrelated vectors", () => {
  const a = unitVector(11);
  const b = unitVector(12);
  assert.ok(Math.abs(cosineDistance(a, a)) < 1e-9);
  assert.ok(cosineDistance(a, b) > 0.35);
});

const realRun = process.env.REAL_DIARISATION === "true";

test(
  "real two-voice clip: Whisper transcript gets two distinct speaker labels",
  { skip: !realRun, timeout: 900_000 },
  async () => {
    const { WhisperTranscriptionService } = await import(
      "../lib/services/transcription.ts"
    );

    const dir = mkdtempSync(join(tmpdir(), "amet-real-diarise-"));
    const clip = join(dir, "two-voices.wav");
    try {
      // ffmpeg's flite voices: slt (female) and rms (male) are different
      // enough to be separable. Alternate sentences between the two voices.
      const lines = [
        ["slt", "Hello, thanks for joining the quarterly review. Let us start with the roadmap."],
        ["rms", "Sounds good. I think we should move the data pipeline work ahead of the dashboard."],
        ["slt", "I agree with that order. Can you take the pipeline and report back on Friday?"],
        ["rms", "Yes, I will own the pipeline. Please send the calendar invite for the review."],
        ["slt", "One more thing, we need the reporting numbers ready before the board meeting."],
        ["rms", "Understood. I will have the dashboard numbers ready by Thursday morning."],
      ];
      const filter = lines
        .map(
          ([voiceName, text], i) =>
            `flite=text='${text}':voice=${voiceName}[a${i}]`,
        )
        .join(";");
      const inputs = lines.map((_, i) => `[a${i}]`).join("");
      execFileSync("ffmpeg", [
        "-y",
        "-loglevel",
        "error",
        "-f",
        "lavfi",
        "-i",
        `anullsrc=r=16000:cl=mono:d=1`,
        "-filter_complex",
        `${filter};${inputs}concat=n=${lines.length}:v=0:a=1[out]`,
        "-map",
        "[out]",
        "-ar",
        "16000",
        clip,
      ]);

      const service = new WhisperTranscriptionService();
      const result = await service.poll(clip);
      assert.ok(result);

      const labels = result.segments.map((s) => s.speakerLabel);
      const distinct = new Set(labels);

      console.log("── real diarisation run ──");
      for (const segment of result.segments) {
        console.log(
          `[${segment.startTimeSeconds}s-${segment.endTimeSeconds}s] ${segment.speakerLabel}: ${segment.text}`,
        );
      }
      console.log(`distinct speakers: ${[...distinct].join(", ")}`);

      assert.ok(result.segments.length > 0, "expected transcript segments");
      assert.ok(!labels.includes(null), "every segment should carry a label");
      assert.equal(distinct.size, 2, `expected 2 speakers, got ${[...distinct]}`);
      assert.deepEqual([...distinct], ["Speaker 1", "Speaker 2"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
);
