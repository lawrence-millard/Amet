// ─── Local background job worker ────────────────────────────────────────────
//
// Development convenience only. On Vercel the process does not stay alive
// between requests, so the queue is drained by GET /api/cron/process instead.
// The loop therefore runs only when nothing else is draining: outside
// production and with no CRON_SECRET configured.

import { runNextJob } from "./jobs";

let running = false;
let timer: ReturnType<typeof setInterval> | null = null;

const POLL_INTERVAL_MS = 2000;

/** True when the in-process loop is allowed to run. */
export function shouldAutoStart(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  return !process.env.CRON_SECRET;
}

export function start(): void {
  if (timer) return;
  console.log("[worker] Background job worker started");
  timer = setInterval(tick, POLL_INTERVAL_MS);
  // The dev loop must never be the reason a short-lived process stays alive
  // (test runners, one-off scripts); the Next dev server has its own handles.
  timer.unref?.();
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
    const run = await runNextJob();
    if (!run) return;

    console.log(
      `[worker] Job ${run.jobId} (${run.jobType}): ${run.status}` +
        (run.lastError ? ` (${run.lastError.slice(0, 80)})` : ""),
    );
  } catch (err) {
    console.error("[worker] Error:", err instanceof Error ? err.message : String(err));
  } finally {
    running = false;
  }
}

// Auto-start only where the loop is allowed to own the queue.
if (shouldAutoStart()) start();
