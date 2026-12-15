// ─── Per-invocation time budget ─────────────────────────────────────────────
//
// A serverless invocation is killed at maxDuration with no chance to persist
// anything, which strands the job it was running. Routes that start work set a
// deadline here, and long external calls (Groq) shrink their own timeout to fit
// inside what is left, so the failure is recorded and the job stays retryable.
//
// The deadline is process-wide because the transcriber has no request context;
// in a long-lived dev server a request can inherit another request's deadline,
// which only ever shortens a timeout into a clean retryable failure.

const RESERVE_MS = 5_000;

let deadline: number | null = null;

/** Start a budget for this invocation, e.g. 45 s inside a 60 s function limit. */
export function startBudget(budgetMs: number): void {
  deadline = Date.now() + budgetMs;
}

/** Milliseconds left before the invocation must stop, or null if unbudgeted. */
export function remainingMs(): number | null {
  if (deadline === null) return null;
  return deadline - Date.now();
}

/** Clear the budget (tests, and any caller that wants the default). */
export function clearBudget(): void {
  deadline = null;
}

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
