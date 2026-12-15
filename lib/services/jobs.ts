// ─── Single job execution, shared by the local worker and the cron drain ────
//
// Claims the oldest pending job, runs it, and applies the same follow-ups in
// both places: transcription completion enqueues summary and action items,
// action-item completion marks the meeting completed.

import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { claimAnyJob, claimJob, processNextJob } from "./pipeline";

export interface JobRun {
  jobId: string;
  meetingId: string;
  jobType: string;
  status: string;
  attempt: number;
  lastError: string | null;
}

interface ClaimedJob {
  id: string;
  meetingId: string;
  jobType: string;
  attempt: number;
  maxAttempts: number;
}

/**
 * Run at most one pending job for any meeting. Returns null when the queue is
 * empty, otherwise the outcome of the job that ran.
 */
export async function runNextJob(): Promise<JobRun | null> {
  const claimed = await claimAnyJob();
  return claimed ? runClaimedJob(claimed) : null;
}

/**
 * Run the next pending job for one meeting only, so an inline run cannot pick
 * up another meeting's work.
 */
export async function runJobForMeeting(meetingId: string): Promise<JobRun | null> {
  const claimed = await claimJob(meetingId);
  return claimed ? runClaimedJob(claimed) : null;
}

async function runClaimedJob(claimed: ClaimedJob): Promise<JobRun> {

  const meeting = await db.query.meetings.findFirst({
    where: (m, { eq: e }) => e(m.id, claimed.meetingId),
  });

  if (!meeting || meeting.deletedAt) {
    await db
      .update(schema.processingJobs)
      .set({
        status: "cancelled",
        lastError: "Meeting deleted",
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.processingJobs.id, claimed.id));

    return {
      jobId: claimed.id,
      meetingId: claimed.meetingId,
      jobType: claimed.jobType,
      status: "cancelled",
      attempt: claimed.attempt,
      lastError: "Meeting deleted",
    };
  }

  const result = await processNextJob(claimed.meetingId, {
    id: claimed.id,
    jobType: claimed.jobType,
    attempt: claimed.attempt,
    maxAttempts: claimed.maxAttempts,
  });

  if (!result) {
    return {
      jobId: claimed.id,
      meetingId: claimed.meetingId,
      jobType: claimed.jobType,
      status: "cancelled",
      attempt: claimed.attempt,
      lastError: null,
    };
  }

  // Each dependent stage is queued only after its predecessor completes. This
  // keeps overlapping drains from running summary and action items concurrently.
  if (result.status === "completed" && result.jobType === "transcription") {
    await db.insert(schema.processingJobs).values({
      meetingId: claimed.meetingId,
      jobType: "summary",
      status: "pending",
    });
  }

  if (result.status === "completed" && result.jobType === "summary") {
    await db.insert(schema.processingJobs).values({
      meetingId: claimed.meetingId,
      jobType: "action_items",
      status: "pending",
    });
  }

  // Last stage done: the meeting itself is complete (unless it was deleted).
  if (result.jobType === "action_items" && result.status === "completed") {
    const current = await db.query.meetings.findFirst({
      where: (m, { eq: e }) => e(m.id, claimed.meetingId),
    });
    if (current && !current.deletedAt) {
      await db
        .update(schema.meetings)
        .set({ status: "completed", updatedAt: new Date() })
        .where(eq(schema.meetings.id, claimed.meetingId));
    }
  }

  return {
    jobId: claimed.id,
    meetingId: claimed.meetingId,
    jobType: result.jobType,
    status: result.status,
    attempt: result.attempt,
    lastError: result.lastError ?? null,
  };
}
