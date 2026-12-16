// ─── Processing pipeline — orchestrates transcription, summary, action items ──

import { eq, and, isNull, sql } from "drizzle-orm";
import { unlink } from "node:fs/promises";
import { db, schema } from "@/db";
import { storage, transcription, ai, uploadLimitBytes } from "./index";
import { AudioTooLargeError } from "./transcription.groq";

export interface JobStatus {
  jobType: string;
  status: string;
  attempt: number;
  lastError?: string | null;
}

/**
 * Claim the oldest pending job for a meeting atomically.
 * Uses a conditional UPDATE that only succeeds if status is 'pending'.
 * Returns the claimed job row, or null if no pending job exists.
 */
export async function claimJob(meetingId: string) {
  const rows = await db.execute(sql`
    UPDATE processing_jobs
    SET status = 'running', started_at = NOW(), updated_at = NOW()
    WHERE id = (
      SELECT candidate.id FROM processing_jobs candidate
      WHERE candidate.meeting_id = ${meetingId}::uuid AND candidate.status = 'pending'
        AND (
          candidate.job_type <> 'action_items'
          OR EXISTS (
            SELECT 1 FROM processing_jobs summary
            WHERE summary.meeting_id = candidate.meeting_id
              AND summary.job_type = 'summary'
              AND summary.status = 'completed'
          )
        )
      ORDER BY candidate.created_at ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id, meeting_id, job_type, attempt, max_attempts
  `);
  if (!rows || rows.length === 0) return null;
  const r = rows[0] as Record<string, unknown>;
  return {
    id: r.id as string,
    meetingId: r.meeting_id as string,
    jobType: r.job_type as string,
    attempt: r.attempt as number,
    maxAttempts: r.max_attempts as number,
  };
}

/**
 * Return jobs left 'running' by an invocation that died mid-flight (a killed
 * serverless function never gets to clean up) back to the queue. A reclaimed
 * run counts as an attempt, and exhausting max_attempts fails the job and its
 * meeting rather than retrying a job that keeps killing its invocation.
 */
async function reclaimStalledJobs(): Promise<void> {
  const rows = await db.execute(sql`
    UPDATE processing_jobs
    SET attempt = attempt + 1,
        status = CASE WHEN attempt + 1 > max_attempts THEN 'failed' ELSE 'pending' END,
        last_error = 'Reclaimed after a stalled run',
        completed_at = CASE WHEN attempt + 1 > max_attempts THEN NOW() ELSE completed_at END,
        updated_at = NOW()
    WHERE status = 'running' AND started_at < NOW() - INTERVAL '10 minutes'
    RETURNING meeting_id, status
  `);

  const exhausted = (rows as unknown as Array<{ meeting_id: string; status: string }>).filter(
    (row) => row.status === "failed",
  );
  for (const row of exhausted) {
    await db.execute(sql`
      UPDATE meetings SET status = 'failed', updated_at = NOW()
      WHERE id = ${row.meeting_id}::uuid AND deleted_at IS NULL
    `);
  }
}

/**
 * Atomically claim any pending job across all meetings.
 * Used by the worker, the cron drain and the inline first job.
 */
async function claimAnyJob() {
  await reclaimStalledJobs();

  const rows = await db.execute(sql`
    UPDATE processing_jobs
    SET status = 'running', started_at = NOW(), updated_at = NOW()
    WHERE id = (
      SELECT candidate.id FROM processing_jobs candidate
      WHERE candidate.status = 'pending'
        AND (
          candidate.job_type <> 'action_items'
          OR EXISTS (
            SELECT 1 FROM processing_jobs summary
            WHERE summary.meeting_id = candidate.meeting_id
              AND summary.job_type = 'summary'
              AND summary.status = 'completed'
          )
        )
      ORDER BY candidate.created_at ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id, meeting_id, job_type, attempt, max_attempts
  `);
  if (!rows || rows.length === 0) return null;
  const r = rows[0] as Record<string, unknown>;
  return {
    id: r.id as string,
    meetingId: r.meeting_id as string,
    jobType: r.job_type as string,
    attempt: r.attempt as number,
    maxAttempts: r.max_attempts as number,
  };
}

/**
 * Check whether the meeting is still active. Returns true if processing
 * should proceed, false if the meeting was deleted or the job was cancelled.
 */
async function isMeetingActive(meetingId: string): Promise<boolean> {
  const meeting = await db.query.meetings.findFirst({
    where: (m, { eq }) => eq(m.id, meetingId),
  });
  if (!meeting || meeting.deletedAt) return false;
  return true;
}

/**
 * Check whether a specific job is still in 'running' state.
 * If someone cancelled it (set to 'cancelled' or 'failed'), we must stop.
 */
async function isJobRunning(jobId: string): Promise<boolean> {
  const job = await db.query.processingJobs.findFirst({
    where: (j, { eq }) => eq(j.id, jobId),
  });
  return job?.status === "running";
}

export type MeetingProcessOutcome =
  | { kind: "awaiting_upload"; status: string }
  | { kind: "failed"; status: string }
  | { kind: "idle"; status: string }
  | { kind: "completed"; status: string }
  | { kind: "processed"; status: string; job: JobStatus };

/** Advance an owned meeting without inferring completion from an empty queue. */
export async function advanceMeetingProcessing(
  meeting: { id: string; status: string },
): Promise<MeetingProcessOutcome> {
  if (meeting.status === "awaiting_upload") {
    return { kind: "awaiting_upload", status: meeting.status };
  }

  const jobs = await db.query.processingJobs.findMany({
    where: eq(schema.processingJobs.meetingId, meeting.id),
    orderBy: (j, { asc }) => asc(j.createdAt),
  });

  if (jobs.some((job) => job.status === "pending")) {
    const result = await processNextJob(meeting.id);
    const current = await db.query.meetings.findFirst({
      where: eq(schema.meetings.id, meeting.id),
      columns: { status: true },
    });
    const status = current?.status ?? meeting.status;
    return result
      ? { kind: "processed", status, job: result }
      : { kind: "idle", status };
  }

  if (jobs.some((job) => job.status === "failed")) {
    return { kind: "failed", status: "failed" };
  }

  if (jobs.length > 0 && jobs.every((job) => job.status === "completed")) {
    await db
      .update(schema.meetings)
      .set({ status: "completed", updatedAt: new Date() })
      .where(
        and(
          eq(schema.meetings.id, meeting.id),
          isNull(schema.meetings.deletedAt),
        ),
      );
    return { kind: "completed", status: "completed" };
  }

  return { kind: "idle", status: meeting.status };
}

/** Process one pending job for a meeting. Returns the updated job status.
 *  If `preClaimed` is provided, uses that already-claimed job instead of
 *  atomically claiming one (used by the background worker). */
export async function processNextJob(
  meetingId: string,
  preClaimed?: { id: string; jobType: string; attempt: number; maxAttempts: number },
): Promise<JobStatus | null> {
  // Check if the meeting is active
  if (!(await isMeetingActive(meetingId))) {
    // Cancel pending jobs silently
    await db.execute(sql`
      UPDATE processing_jobs
      SET status = 'cancelled', last_error = 'Meeting deleted',
          completed_at = NOW(), updated_at = NOW()
      WHERE meeting_id = ${meetingId}::uuid AND status IN ('pending', 'running')
    `);
    return null;
  }

  // Use pre-claimed job or atomically claim one
  const job = preClaimed ?? await claimJob(meetingId);
  if (!job) return null;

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

    // Only mark completed if the job is still running (not cancelled mid-flight)
    if (!(await isJobRunning(job.id))) {
      return {
        jobType: job.jobType,
        status: "cancelled",
        attempt: job.attempt,
      };
    }

    const completed = await db.transaction(async (tx) => {
      // Match deletion's lock order so completion and purge cannot deadlock.
      const [activeMeeting] = await tx
        .select({ id: schema.meetings.id })
        .from(schema.meetings)
        .where(and(eq(schema.meetings.id, meetingId), isNull(schema.meetings.deletedAt)))
        .for("update");
      if (!activeMeeting) return false;

      const [updated] = await tx
        .update(schema.processingJobs)
        .set({ status: "completed", completedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(schema.processingJobs.id, job.id), eq(schema.processingJobs.status, "running")))
        .returning({ id: schema.processingJobs.id });
      if (!updated) return false;

      // Completion and the next stage commit together. A failed enqueue leaves
      // the parent running so the existing catch path makes it retryable.
      const nextJobType = job.jobType === "transcription"
        ? "summary"
        : job.jobType === "summary"
          ? "action_items"
          : null;
      if (nextJobType) {
        const [existing] = await tx
          .select({ id: schema.processingJobs.id })
          .from(schema.processingJobs)
          .where(
            and(
              eq(schema.processingJobs.meetingId, meetingId),
              eq(schema.processingJobs.jobType, nextJobType),
            ),
          )
          .limit(1);
        if (!existing) {
          await tx.insert(schema.processingJobs).values({
            meetingId,
            jobType: nextJobType,
            status: "pending",
          });
        }
      } else if (job.jobType === "action_items") {
        await tx
          .update(schema.meetings)
          .set({ status: "completed", updatedAt: new Date() })
          .where(and(eq(schema.meetings.id, meetingId), isNull(schema.meetings.deletedAt)));
      }

      return true;
    });

    return {
      jobType: job.jobType,
      status: completed ? "completed" : "cancelled",
      attempt: job.attempt,
    };
  } catch (error) {
    // Re-check if job was cancelled while we were processing
    if (!(await isJobRunning(job.id))) {
      return {
        jobType: job.jobType,
        status: "cancelled",
        attempt: job.attempt,
      };
    }

    const errMsg = error instanceof Error ? error.message : String(error);
    const newAttempt = job.attempt + 1;

    if (newAttempt > job.maxAttempts) {
      // Mark job as failed — only if still running
      await db
        .update(schema.processingJobs)
        .set({
          status: "failed",
          attempt: newAttempt,
          lastError: errMsg,
          completedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(and(eq(schema.processingJobs.id, job.id), eq(schema.processingJobs.status, "running")));

      // Mark meeting as failed — only if not deleted
      if (await isMeetingActive(meetingId)) {
        await db
          .update(schema.meetings)
          .set({ status: "failed", updatedAt: new Date() })
          .where(eq(schema.meetings.id, meetingId));
      }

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
      .where(and(eq(schema.processingJobs.id, job.id), eq(schema.processingJobs.status, "running")));

    return {
      jobType: job.jobType,
      status: "pending",
      attempt: newAttempt,
      lastError: errMsg,
    };
  }
}

/** Download audio from storage to a local temp file for Whisper. */
async function downloadAudioForTranscription(key: string) {
  if (process.env.FAKE_SERVICES === "true") {
    return { path: key, temporary: false };
  }
  try {
    return { path: await storage().downloadToTempFile(key), temporary: true };
  } catch {
    // A local mirror may still resolve the key. A transcriber that cannot read
    // the path fails with its own message, which keeps the job retryable.
    return { path: key, temporary: false };
  }
}

/** Guard: throw if meeting is deleted or job is no longer running. */
async function guardActive(meetingId: string, jobId: string): Promise<void> {
  if (!(await isMeetingActive(meetingId))) {
    throw new Error("Meeting deleted during processing");
  }
  if (!(await isJobRunning(jobId))) {
    throw new Error("Job cancelled during processing");
  }
}

async function processTranscription(meetingId: string, jobId: string) {
  await guardActive(meetingId, jobId);

  const meeting = await db.query.meetings.findFirst({
    where: (m, { eq }) => eq(m.id, meetingId),
  });
  if (!meeting) throw new Error(`Meeting ${meetingId} not found`);

  // For pasted transcripts, skip transcription
  if (meeting.sourceType === "paste" && meeting.pastedTranscript) {
    await db
      .update(schema.meetings)
      .set({ audioDurationSeconds: 0, updatedAt: new Date() })
      .where(eq(schema.meetings.id, meetingId));
    return;
  }

  const audioKey = meeting.audioR2Key ?? "";

  // A file over the configured transcriber's per-request limit can never
  // transcribe — fail it with the re-encode guidance instead of burning
  // attempts on a guaranteed rejection.
  const limitBytes = uploadLimitBytes();
  if (meeting.audioSizeBytes && limitBytes !== null && meeting.audioSizeBytes > limitBytes) {
    throw new AudioTooLargeError(meeting.audioSizeBytes, limitBytes);
  }

  // Duration is written only after every segment is stored. Together with a
  // saved segment it is the durable checkpoint that lets a requeued completion
  // retry skip transcription and repeat only the idempotent storage deletion.
  if (meeting.audioDurationSeconds !== null) {
    const savedSegment = await db.query.transcriptSegments.findFirst({
      where: (s, { eq }) => eq(s.meetingId, meetingId),
    });
    if (savedSegment) {
      if (audioKey) await storage().delete(audioKey);
      return;
    }
  }

  const audio = await downloadAudioForTranscription(audioKey);

  try {
    await guardActive(meetingId, jobId);

    const externalId = await transcription().submit(
      audio.path,
      meeting.language ?? "en",
    );

    await guardActive(meetingId, jobId);

    // Wait for completion
    let result = null;
    result = await transcription().poll(externalId);
    if (!result) {
      for (let i = 0; i < 60; i++) {
        await guardActive(meetingId, jobId);
        await new Promise((r) => setTimeout(r, 2000));
        result = await transcription().poll(externalId);
        if (result) break;
      }
    }

    if (!result) throw new Error("Transcription timed out");

    await guardActive(meetingId, jobId);

    // Delete existing segments and store new ones (idempotent)
    await db
      .delete(schema.transcriptSegments)
      .where(eq(schema.transcriptSegments.meetingId, meetingId));

    await guardActive(meetingId, jobId);

    let idx = 0;
    for (const seg of result.segments) {
      await guardActive(meetingId, jobId);
      try {
        await db.insert(schema.transcriptSegments).values({
          meetingId,
          segmentIndex: idx++,
          speakerLabel: seg.speakerLabel,
          startTimeSeconds: seg.startTimeSeconds,
          endTimeSeconds: seg.endTimeSeconds,
          text: seg.text,
        });
      } catch (err: unknown) {
        // Unique violation on retry: skip duplicate segment
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes("unique") || msg.includes("duplicate")) {
          idx++;
          continue;
        }
        throw err;
      }
    }

    await guardActive(meetingId, jobId);

    await db
      .update(schema.meetings)
      .set({
        audioDurationSeconds: result.durationSeconds,
        language: result.language,
        updatedAt: new Date(),
      })
      .where(eq(schema.meetings.id, meetingId));

    if (audioKey) {
      // A storage failure keeps the job retryable and leaves the source available.
      await storage().delete(audioKey);
    }
  } finally {
    if (audio.temporary) {
      try {
        await unlink(audio.path);
      } catch (error) {
        console.error(
          "[transcription] Could not remove temporary audio:",
          error instanceof Error ? error.message : String(error),
        );
      }
    }
  }
}

async function processSummary(meetingId: string, jobId: string) {
  await guardActive(meetingId, jobId);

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

  if (!transcript.trim()) {
    // No speech detected — fail the job gracefully
    throw new Error("No speech detected in transcript");
  }

  await guardActive(meetingId, jobId);

  const result = await ai().summarize(transcript);

  await guardActive(meetingId, jobId);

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

  await guardActive(meetingId, jobId);

  // Replace existing action items so a retried or repeated summary job
  // doesn't duplicate them
  await db
    .delete(schema.actionItems)
    .where(eq(schema.actionItems.meetingId, meetingId));

  await guardActive(meetingId, jobId);

  // Store action items
  if (result.actionItems.length > 0) {
    for (const item of result.actionItems) {
      await guardActive(meetingId, jobId);
      await db.insert(schema.actionItems).values({
        meetingId,
        description: item.description,
        ownerHint: item.ownerHint,
        done: false,
      });
    }
  }
}

async function processActionItems(meetingId: string, jobId: string) {
  await guardActive(meetingId, jobId);

  const meeting = await db.query.meetings.findFirst({
    where: (m, { eq }) => eq(m.id, meetingId),
  });
  if (!meeting) throw new Error(`Meeting ${meetingId} not found`);

  const segments = await db.query.transcriptSegments.findMany({
    where: (s, { eq }) => eq(s.meetingId, meetingId),
    orderBy: (s, { asc }) => asc(s.segmentIndex),
  });

  const transcript = segments
    .map((s) => `[${s.speakerLabel ?? "?"}] ${s.text}`)
    .join("\n");

  if (!transcript.trim()) {
    throw new Error("No speech detected in transcript");
  }

  await guardActive(meetingId, jobId);

  const result = await ai().summarize(transcript);

  await guardActive(meetingId, jobId);

  // Replace existing action items
  await db
    .delete(schema.actionItems)
    .where(eq(schema.actionItems.meetingId, meetingId));

  await guardActive(meetingId, jobId);

  for (const item of result.actionItems) {
    await guardActive(meetingId, jobId);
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

// Re-export claimAnyJob for the worker
export { claimAnyJob };
