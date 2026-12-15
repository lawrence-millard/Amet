// ─── GET /api/cron/process — platform-driven job drain ──────────────────────
//
// Vercel invokes this on the schedule in vercel.json with "Authorization:
// Bearer $CRON_SECRET". Each invocation claims and processes a small number of
// jobs, then exits; nothing is kept alive between invocations.

import { clearBudget, hasBudgetFor, startBudget } from "@/lib/services/budget";
import { runNextJob, type JobRun } from "@/lib/services/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Jobs per invocation. Kept small so one call stays inside the function limit. */
export const MAX_JOBS_PER_INVOCATION = 3;

/**
 * Work budget inside the 60 s function limit. Long calls (the Groq request)
 * shrink to whatever is left, so a late job still records its outcome.
 */
const INVOCATION_BUDGET_MS = 45_000;

/** Do not start another job with less than this left. */
const MIN_TIME_TO_START_MS = 15_000;

function isAuthorised(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

export async function GET(request: Request) {
  if (!isAuthorised(request)) {
    return Response.json({ ok: false, error: "Unauthorised." }, { status: 401 });
  }

  startBudget(INVOCATION_BUDGET_MS);

  const jobs: JobRun[] = [];
  const errors: string[] = [];

  try {
    for (let i = 0; i < MAX_JOBS_PER_INVOCATION; i++) {
      if (!hasBudgetFor(MIN_TIME_TO_START_MS)) break;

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
  } finally {
    clearBudget();
  }

  return Response.json({
    ok: errors.length === 0,
    processed: jobs.length,
    jobs,
    errors,
  });
}
