// ─── GET /api/cron/process — platform-driven job drain ──────────────────────
//
// Vercel invokes this on the schedule in vercel.json with "Authorization:
// Bearer $CRON_SECRET". Each invocation claims and processes a small number of
// jobs, then exits; nothing is kept alive between invocations.

import { runNextJob, type JobRun } from "@/lib/services/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Jobs per invocation. Kept small so one call stays inside the function limit. */
export const MAX_JOBS_PER_INVOCATION = 3;

function isAuthorised(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

export async function GET(request: Request) {
  if (!isAuthorised(request)) {
    return Response.json({ ok: false, error: "Unauthorised." }, { status: 401 });
  }

  const jobs: JobRun[] = [];
  const errors: string[] = [];

  for (let i = 0; i < MAX_JOBS_PER_INVOCATION; i++) {
    let run: JobRun | null;
    try {
      run = await runNextJob();
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
      break;
    }

    if (!run) break;
    jobs.push(run);

    // A completed stage is followed by the next queued stage, so keep going.
    // Anything else (retryable failure, cancelled, exhausted) stops this
    // invocation rather than burning the remaining attempts in one call.
    if (run.status !== "completed") break;
  }

  return Response.json({
    ok: errors.length === 0,
    processed: jobs.length,
    jobs,
    errors,
  });
}
