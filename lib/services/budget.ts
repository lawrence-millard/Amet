// ─── Per-invocation time budget ─────────────────────────────────────────────
//
// A serverless invocation is killed at maxDuration with no chance to persist
// anything, which strands the job it was running. Routes that start work set a
// deadline here, and long external calls shrink their own timeout to fit inside
// what is left, so the failure is recorded and the job stays retryable.
//
// AsyncLocalStorage keeps overlapping invocations on one warm instance isolated:
// clearing one request's budget cannot unbudget another request.

import { AsyncLocalStorage } from "node:async_hooks";

const RESERVE_MS = 5_000;

interface BudgetState {
  deadline: number | null;
}

const context = new AsyncLocalStorage<BudgetState>();

/**
 * Start a budget for this invocation, e.g. 45 s inside a 60 s function limit.
 * Never extends one already running in the same scope: the earliest wins.
 */
export function startBudget(budgetMs: number): void {
  const next = Date.now() + budgetMs;
  const current = context.getStore();
  if (current) {
    current.deadline = current.deadline === null ? next : Math.min(current.deadline, next);
  } else {
    context.enterWith({ deadline: next });
  }
}

/** Run one isolated invocation scope and always clear only its own budget. */
export async function withBudget<T>(
  budgetMs: number,
  work: () => Promise<T>,
): Promise<T> {
  return context.run({ deadline: Date.now() + budgetMs }, async () => {
    try {
      return await work();
    } finally {
      clearBudget();
    }
  });
}

/** Milliseconds left before the invocation must stop, or null if unbudgeted. */
export function remainingMs(): number | null {
  const deadline = context.getStore()?.deadline;
  if (deadline === undefined || deadline === null) return null;
  return deadline - Date.now();
}

/** Clear the current invocation's budget so its later work is unbudgeted. */
export function clearBudget(): void {
  const current = context.getStore();
  if (current) current.deadline = null;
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
