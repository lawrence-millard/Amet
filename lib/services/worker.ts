// ─── Background job worker ──────────────────────────────────────────────────
//
// Picks up pending processing_jobs and runs them atomically. Started on first
// import (typically when any API route loads the services module). Runs at most
// one job at a time.

import { processNextJob, claimAnyJob, type JobStatus } from "./pipeline";
import { eq } from "drizzle-orm";

let running = false;
let timer: ReturnType<typeof setInterval> | null = null;

const POLL_INTERVAL_MS = 2000;

export function start(): void {
  if (timer) return;
  console.log("[worker] Background job worker started");
  timer = setInterval(tick, POLL_INTERVAL_MS);
  tick(); // immediate first tick
}

/** Stop the worker (for tests to exit cleanly). */
export function stop(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
    console.log("[worker] Background job worker stopped");
  }
}

export function isRunning(): boolean {
  return running;
}

async function tick(): Promise<void> {
  if (running) return;
  running = true;

  try {
    // Atomically claim any pending job
    const claimed = await claimAnyJob();
    if (!claimed) return;

    const { db: dbMod, schema: schemaMod } = await import("@/db");

    // Check if the meeting is still active before processing
    const meeting = await dbMod.query.meetings.findFirst({
      where: (m, { eq: e }) => e(m.id, claimed.meetingId),
    });
    if (!meeting || meeting.deletedAt) {
      // Meeting deleted — cancel the job we just claimed
      await dbMod
        .update(schemaMod.processingJobs)
        .set({
          status: "cancelled",
          lastError: "Meeting deleted",
          completedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(schemaMod.processingJobs.id, claimed.id));
      return;
    }

    console.log(`[worker] Processing job ${claimed.id} (${claimed.jobType}) for meeting ${claimed.meetingId}`);
    const result: JobStatus | null = await processNextJob(claimed.meetingId, {
      id: claimed.id,
      jobType: claimed.jobType,
      attempt: claimed.attempt,
      maxAttempts: claimed.maxAttempts,
    });

    if (result) {
      console.log(
        `[worker] Job ${claimed.id}: ${result.status}` +
          (result.lastError ? ` (${result.lastError.slice(0, 80)})` : ""),
      );

      // If transcription completed, chain summary + action_items jobs
      if (result.jobType === "transcription" && result.status === "completed") {
        await dbMod.insert(schemaMod.processingJobs).values({
          meetingId: claimed.meetingId,
          jobType: "summary",
          status: "pending",
        });
        await dbMod.insert(schemaMod.processingJobs).values({
          meetingId: claimed.meetingId,
          jobType: "action_items",
          status: "pending",
        });
      }

      // If action_items completed, mark meeting as completed — only if not deleted
      if (result.jobType === "action_items" && result.status === "completed") {
        const m = await dbMod.query.meetings.findFirst({
          where: (mm, { eq: e }) => e(mm.id, claimed.meetingId),
        });
        if (m && !m.deletedAt) {
          await dbMod
            .update(schemaMod.meetings)
            .set({ status: "completed", updatedAt: new Date() })
            .where(eq(schemaMod.meetings.id, claimed.meetingId));
        }
      }
    }
  } catch (err) {
    console.error("[worker] Error:", err instanceof Error ? err.message : String(err));
  } finally {
    running = false;
  }
}

// Auto-start on first import
start();
