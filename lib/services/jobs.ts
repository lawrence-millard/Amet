// ─── Single job execution, shared by the local worker and the cron drain ────
//
// Claims the oldest pending job and runs it. Completion, dependent-stage
// enqueueing, and meeting completion are transactional in the pipeline.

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

  return {
    jobId: claimed.id,
    meetingId: claimed.meetingId,
    jobType: result.jobType,
    status: result.status,
    attempt: result.attempt,
    lastError: result.lastError ?? null,
  };
}
