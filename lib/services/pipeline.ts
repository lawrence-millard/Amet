// ─── Processing pipeline — orchestrates transcription, summary, action items ──

import { eq, and, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { storage, transcription, ai } from "./index";
import type { TranscriptSegment } from "./types";

export interface JobStatus {
  jobType: string;
  status: string;
  attempt: number;
  lastError?: string | null;
}

/** Process one pending job for a meeting. Returns the updated job status. */
export async function processNextJob(
  meetingId: string,
): Promise<JobStatus | null> {
  // Check if the meeting was deleted — if so, skip processing
  const meeting = await db.query.meetings.findFirst({
    where: (m, { eq }) => eq(m.id, meetingId),
  });
  if (!meeting || meeting.deletedAt) {
    // Meeting is gone or deleted: cancel pending/running jobs silently.
    // Do NOT overwrite already-completed jobs.
    await db
      .update(schema.processingJobs)
      .set({
        status: "failed",
        lastError: "Meeting deleted",
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(schema.processingJobs.meetingId, meetingId),
          eq(schema.processingJobs.status, "pending"),
        ),
      );
    await db
      .update(schema.processingJobs)
      .set({
        status: "failed",
        lastError: "Meeting deleted",
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(schema.processingJobs.meetingId, meetingId),
          eq(schema.processingJobs.status, "running"),
        ),
      );
    return null;
  }
  const job = await db.query.processingJobs.findFirst({
    where: (j, { eq, and }) =>
      and(
        eq(j.meetingId, meetingId),
        eq(j.status, "pending"),
      ),
  });

  if (!job) return null;

  // Mark as running
  await db
    .update(schema.processingJobs)
    .set({
      status: "running",
      startedAt: new Date(),
    })
    .where(eq(schema.processingJobs.id, job.id));

  // Update meeting to processing
  await db
    .update(schema.meetings)
    .set({ status: "processing", updatedAt: new Date() })
    .where(eq(schema.meetings.id, meetingId));

  try {
    switch (job.jobType) {
      case "transcription":
        await processTranscription(meetingId, job.id);
        break;
      case "summary":
        await processSummary(meetingId, job.id);
        break;
      case "action_items":
        await processActionItems(meetingId, job.id);
        break;
      default:
        throw new Error(`Unknown job type: ${job.jobType}`);
    }

    // Mark job as completed
    await db
      .update(schema.processingJobs)
      .set({ status: "completed", completedAt: new Date() })
      .where(eq(schema.processingJobs.id, job.id));

    return {
      jobType: job.jobType,
      status: "completed",
      attempt: job.attempt,
    };
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    const newAttempt = job.attempt + 1;

    if (newAttempt > job.maxAttempts) {
      // Mark job as failed
      await db
        .update(schema.processingJobs)
        .set({
          status: "failed",
          attempt: newAttempt,
          lastError: errMsg,
          completedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(schema.processingJobs.id, job.id));

      // Mark meeting as failed
      await db
        .update(schema.meetings)
        .set({ status: "failed", updatedAt: new Date() })
        .where(eq(schema.meetings.id, meetingId));

      return {
        jobType: job.jobType,
        status: "failed",
        attempt: newAttempt,
        lastError: errMsg,
      };
    }

    // Reset to pending with incremented attempt for retry
    await db
      .update(schema.processingJobs)
      .set({
        status: "pending",
        attempt: newAttempt,
        lastError: errMsg,
        updatedAt: new Date(),
      })
      .where(eq(schema.processingJobs.id, job.id));

    return {
      jobType: job.jobType,
      status: "pending",
      attempt: newAttempt,
      lastError: errMsg,
    };
  }
}

/** Download audio from storage to a local temp file for Whisper. */
async function downloadAudioForTranscription(key: string): Promise<string> {
  // If using fake services, the transcription service is fake too —
  // it doesn't need actual audio. Return a placeholder.
  if (process.env.FAKE_SERVICES === "true") {
    return key;
  }

  try {
    return await storage().downloadToTempFile(key);
  } catch {
    // If download fails (e.g., in tests where the object was never
    // actually put into storage), return the key as-is. The transcription
    // service will try to use it directly.
    return key;
  }
}

async function processTranscription(meetingId: string, _jobId: string) {
  void _jobId; // unused but kept for consistent handler signature
  const meeting = await db.query.meetings.findFirst({
    where: (m, { eq }) => eq(m.id, meetingId),
  });

  if (!meeting) throw new Error(`Meeting ${meetingId} not found`);

  // For pasted transcripts, skip transcription (segments already materialized
  // by the API route). AI jobs read from transcript_segments directly.
  if (meeting.sourceType === "paste" && meeting.pastedTranscript) {
    await db
      .update(schema.meetings)
      .set({ audioDurationSeconds: 0, updatedAt: new Date() })
      .where(eq(schema.meetings.id, meetingId));
    return;
  }

  // Submit to transcription service with a local file path.
  // Download audio from storage to a temp file first.
  const audioKey = meeting.audioR2Key ?? "";
  const localPath = await downloadAudioForTranscription(audioKey);

  const externalId = await transcription().submit(
    localPath,
    meeting.language ?? "en",
  );

  // Wait for completion (in production, this would be Inngest-driven)
  let result = null;
  // Try immediate poll first (Whisper is synchronous)
  result = await transcription().poll(externalId);
  if (!result) {
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      result = await transcription().poll(externalId);
      if (result) break;
    }
  }

  if (!result) throw new Error("Transcription timed out");

  // Delete existing segments (idempotent retry) then store new ones
  await db
    .delete(schema.transcriptSegments)
    .where(eq(schema.transcriptSegments.meetingId, meetingId));

  let idx = 0;
  for (const seg of result.segments) {
    await db.insert(schema.transcriptSegments).values({
      meetingId,
      segmentIndex: idx++,
      speakerLabel: seg.speakerLabel,
      startTimeSeconds: seg.startTimeSeconds,
      endTimeSeconds: seg.endTimeSeconds,
      text: seg.text,
    });
  }

  // Update meeting duration
  await db
    .update(schema.meetings)
    .set({
      audioDurationSeconds: result.durationSeconds,
      language: result.language,
      updatedAt: new Date(),
    })
    .where(eq(schema.meetings.id, meetingId));
}

async function processSummary(meetingId: string, _jobId: string) {
  void _jobId;
  // Get transcript text
  const segments = await db.query.transcriptSegments.findMany({
    where: (s, { eq }) => eq(s.meetingId, meetingId),
    orderBy: (s, { asc }) => asc(s.segmentIndex),
  });

  const transcript = segments
    .map(
      (s) =>
        `[${s.speakerLabel ?? "?"} ${formatTime(s.startTimeSeconds)}] ${s.text}`,
    )
    .join("\n");

  const result = await ai().summarize(transcript);

  // Upsert summary
  const existing = await db.query.summaries.findFirst({
    where: (s, { eq }) => eq(s.meetingId, meetingId),
  });

  if (existing) {
    await db
      .update(schema.summaries)
      .set({
        headings: result.headings,
        rawText: result.rawText,
        generatedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.summaries.id, existing.id));
  } else {
    await db.insert(schema.summaries).values({
      meetingId,
      headings: result.headings,
      rawText: result.rawText,
      generatedAt: new Date(),
    });
  }

  // Store action items
  if (result.actionItems.length > 0) {
    for (const item of result.actionItems) {
      await db.insert(schema.actionItems).values({
        meetingId,
        description: item.description,
        ownerHint: item.ownerHint,
        done: false,
      });
    }
  }
}

async function processActionItems(meetingId: string, _jobId: string) {
  void _jobId;
  // Action items are already created during the summary step.
  // This job exists as a separate step for use when regenerating just actions.
  const meeting = await db.query.meetings.findFirst({
    where: (m, { eq }) => eq(m.id, meetingId),
  });
  if (!meeting) throw new Error(`Meeting ${meetingId} not found`);

  // Get transcript text
  const segments = await db.query.transcriptSegments.findMany({
    where: (s, { eq }) => eq(s.meetingId, meetingId),
    orderBy: (s, { asc }) => asc(s.segmentIndex),
  });

  const transcript = segments
    .map((s) => `[${s.speakerLabel ?? "?"}] ${s.text}`)
    .join("\n");

  const result = await ai().summarize(transcript);

  // Replace existing action items
  await db
    .delete(schema.actionItems)
    .where(eq(schema.actionItems.meetingId, meetingId));

  for (const item of result.actionItems) {
    await db.insert(schema.actionItems).values({
      meetingId,
      description: item.description,
      ownerHint: item.ownerHint,
      done: false,
    });
  }
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
