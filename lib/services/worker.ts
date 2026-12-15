// ─── Background job worker ──────────────────────────────────────────────────
//
// Picks up pending processing_jobs and runs them. Started on first import
// (typically when any API route loads the services module). Runs at most
// one job at a time to avoid overloading the machine.

import { processNextJob, type JobStatus } from "./pipeline";

let running = false;
let timer: ReturnType<typeof setInterval> | null = null;

const POLL_INTERVAL_MS = 2000;

function start(): void {
  if (timer) return;
  console.log("[worker] Background job worker started");
  timer = setInterval(tick, POLL_INTERVAL_MS);
  tick(); // immediate first tick
}

async function tick(): Promise<void> {
  if (running) return;
  running = true;

  try {
    // Import db lazily to avoid circular deps at module load
    const { db, schema } = await import("@/db");
    const { eq, asc } = await import("drizzle-orm");

    // Find one pending job
    const job = await db.query.processingJobs.findFirst({
      where: (j, { eq: e }) => e(j.status, "pending"),
      orderBy: (j, { asc }) => asc(j.createdAt),
    });

    if (!job) {
      // No pending jobs — nothing to do
      return;
    }

    console.log(`[worker] Processing job ${job.id} (${job.jobType}) for meeting ${job.meetingId}`);
    const result: JobStatus | null = await processNextJob(job.meetingId);

    if (result) {
      console.log(
        `[worker] Job ${job.id}: ${result.status}` +
          (result.lastError ? ` (${result.lastError.slice(0, 80)})` : ""),
      );

      // If transcription completed, chain summary + action_items jobs
      if (result.jobType === "transcription" && result.status === "completed") {
        await db.insert(schema.processingJobs).values({
          meetingId: job.meetingId,
          jobType: "summary",
          status: "pending",
        });
        await db.insert(schema.processingJobs).values({
          meetingId: job.meetingId,
          jobType: "action_items",
          status: "pending",
        });
      }

      // If action_items completed, mark meeting as completed
      if (result.jobType === "action_items" && result.status === "completed") {
        const { db: db2, schema: schema2 } = await import("@/db");
        await db2
          .update(schema2.meetings)
          .set({ status: "completed", updatedAt: new Date() })
          .where(eq(schema2.meetings.id, job.meetingId));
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
