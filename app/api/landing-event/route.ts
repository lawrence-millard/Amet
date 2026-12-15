import { NextResponse } from "next/server";

import { recordLandingEvent } from "@/lib/landing-events";
import { resolveClientKey } from "@/lib/client-key";
import { rateLimit } from "@/lib/rate-limit";
import { normalizeClientEvent, normalizeSource } from "@/lib/validation";

// Loose ceiling for beacon traffic: one page view fires a couple of events,
// so a small per-client window is plenty and keeps abuse boring.
const RATE_LIMIT = 30;
const RATE_WINDOW_MS = 60_000;

export async function POST(request: Request) {
  const clientKey = resolveClientKey(request.headers, {
    trustProxyHeaders: process.env.TRUST_PROXY_HEADERS,
    nodeEnv: process.env.NODE_ENV,
  });

  // Same fail-closed rule as the waitlist route in production; analytics
  // still answers 204 so nothing is ever surfaced to the visitor.
  if (clientKey.mode === "unconfigured") {
    return new NextResponse(null, { status: 204 });
  }

  const bucketKey =
    clientKey.mode === "shared" ? "landing:shared" : `landing:${clientKey.key}`;
  const { allowed } = rateLimit(bucketKey, RATE_LIMIT, RATE_WINDOW_MS);
  if (!allowed) {
    return new NextResponse(null, { status: 204 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new NextResponse(null, { status: 204 });
  }

  const payload = (body ?? {}) as Record<string, unknown>;
  const event = normalizeClientEvent(payload.event);
  if (!event) {
    return new NextResponse(null, { status: 204 });
  }

  const source = normalizeSource(payload.source);

  await recordLandingEvent(event, source);

  // Always 204, even on insert failure: the caller fired a beacon and is
  // already gone.
  return new NextResponse(null, { status: 204 });
}
