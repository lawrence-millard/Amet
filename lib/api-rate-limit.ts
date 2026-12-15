// ─── Per-user rate limits for signed-in API endpoints ───────────────────────
//
// Limits are keyed by the Clerk user id, so one account can't exhaust an
// endpoint for anyone else. The waitlist route keeps its own client-key based
// limiting in lib/rate-limit.ts.

import { NextResponse } from "next/server";

import { rateLimit } from "./rate-limit";

const WINDOW_MS = 60_000;

/** Requests per minute per signed-in user, per endpoint. */
export const RATE_LIMITS = {
  ask: { limit: 20, windowMs: WINDOW_MS },
  export: { limit: 10, windowMs: WINDOW_MS },
  search: { limit: 60, windowMs: WINDOW_MS },
  summary: { limit: 10, windowMs: WINDOW_MS },
  upload: { limit: 10, windowMs: WINDOW_MS },
} as const;

export type RateLimitedEndpoint = keyof typeof RATE_LIMITS;

/**
 * Count one request against the endpoint's per-user budget. Returns a 429
 * response with a Retry-After header when the budget is spent, or null when
 * the request may proceed.
 */
export function checkUserRateLimit(
  userId: string,
  endpoint: RateLimitedEndpoint,
): NextResponse | null {
  const { limit, windowMs } = RATE_LIMITS[endpoint];
  const { allowed, retryAfterSeconds } = rateLimit(
    `user:${userId}:${endpoint}`,
    limit,
    windowMs,
  );

  if (allowed) return null;

  return NextResponse.json(
    {
      ok: false,
      error: `Too many requests. This endpoint allows ${limit} requests per minute. Try again in ${retryAfterSeconds} seconds.`,
    },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}
