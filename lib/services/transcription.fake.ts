// ─── Fake transcription service — returns canned segments for tests ─────────

import type { TranscriptionService, TranscriptionResult } from "./types";

export class FakeTranscriptionService implements TranscriptionService {
  private jobs = new Map<string, { status: "processing" | "completed" }>();

  async submit(key: string, language?: string): Promise<string> {
    void key; void language;
    const id = `fake-transcript-${Date.now()}`;
    this.jobs.set(id, { status: "completed" }); // Immediate completion for tests
    return id;
  }

  async poll(externalId: string): Promise<TranscriptionResult | null> {
    const job = this.jobs.get(externalId);
    if (!job || job.status !== "completed") return null;

    // Return canned segments that look like a real meeting.
    return {
      language: "en",
      durationSeconds: 45,
      segments: [
        {
          speakerLabel: "Speaker 1",
          startTimeSeconds: 0,
          endTimeSeconds: 8,
          text: "Alright, let's get started. We need to finalize the Q4 roadmap.",
        },
        {
          speakerLabel: "Speaker 2",
          startTimeSeconds: 8.5,
          endTimeSeconds: 18,
          text: "Agreed. My proposal is we focus on the data pipeline first, then the reporting dashboard.",
        },
        {
          speakerLabel: "Speaker 1",
          startTimeSeconds: 19,
          endTimeSeconds: 30,
          text: "That makes sense. Can you own the pipeline piece? I'll take the dashboard.",
        },
        {
          speakerLabel: "Speaker 2",
          startTimeSeconds: 31,
          endTimeSeconds: 38,
          text: "Works for me. Let's sync on Friday to review progress.",
        },
        {
          speakerLabel: "Speaker 1",
          startTimeSeconds: 39,
          endTimeSeconds: 45,
          text: "Great. I'll send calendar invites. Action items: B owns data pipeline, I own dashboard.",
        },
      ],
    };
  }

  async cancel(externalId: string): Promise<void> {
    void externalId;
    // No-op for fake
  }

  /** Set a job to still be processing (for testing retry). */
  setProcessing(externalId: string): void {
    this.jobs.set(externalId, { status: "processing" });
  }
}
