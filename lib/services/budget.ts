// ─── Per-invocation time budget ─────────────────────────────────────────────
//
// A serverless invocation is killed at maxDuration with no chance to persist
// anything, which strands the job it was running. Routes that start work set a
// deadline here, and long external calls (Groq) shrink their own timeout to fit
// inside what is left, so the failure is recorded and the job stays retryable.
//
// The deadline is process-wide because the transcriber has no request context.
// Overlapping invocations on one instance may therefore share it, so the budget
// only ever tightens (an earlier deadline wins) and every route clears it when
// its run ends; a stale or borrowed deadline then shortens a timeout into a
// clean retryable failure rather than extending past a kill.

const RESERVE_MS = 5_000;

let deadline: number | null = null;

/**
 * Start a budget for this invocation, e.g. 45 s inside a 60 s function limit.
 * Never extends one already running: the earliest deadline wins.
 */
export function startBudget(budgetMs: number): void {
  const next = Date.now() + budgetMs;
  deadline = deadline === null ? next : Math.min(deadline, next);
}

/** Milliseconds left before the invocation must stop, or null if unbudgeted. */
export function remainingMs(): number | null {
  if (deadline === null) return null;
  return deadline - Date.now();
}

/** Clear the budget once a budgeted run ends, so later work is unbudgeted. */
export function clearBudget(): void {
  deadline = null;
}

/** Alias used by routes at the end of a run. */
export const endBudget = clearBudget;

/**
 * How long an external call may run now: the configured timeout, capped by the
 * remaining budget minus a reserve to persist the outcome, and never below
 * `minMs` (a shorter timeout than that cannot succeed anyway).
 */
export function timeoutWithinBudget(configuredMs: number, minMs = 5_000): number {
  const remaining = remainingMs();
  if (remaining === null) return configuredMs;
  return Math.max(minMs, Math.min(configuredMs, remaining - RESERVE_MS));
}

/** True when there is enough budget left to be worth starting new work. */
export function hasBudgetFor(minMs = 15_000): boolean {
  const remaining = remainingMs();
  return remaining === null || remaining >= minMs;
}
