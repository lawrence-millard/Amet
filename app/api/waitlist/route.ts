import { NextResponse } from "next/server";

import { db } from "@/db";
import { waitlistEntries } from "@/db/schema";
import { recordLandingEvent } from "@/lib/landing-events";
import { resolveClientKey } from "@/lib/client-key";
import { rateLimit } from "@/lib/rate-limit";
import {
  MAX_EMAIL_LENGTH,
  normalizeEmail,
  normalizeSource,
  parseName,
} from "@/lib/validation";

const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 60_000;

const SUCCESS_MESSAGE =
  "You're on the list. We'll email you when the first release is ready.";

let warnedUnconfigured = false;

// ORM layers wrap driver errors, so walk the cause chain looking for the
// Postgres unique violation on the email column.
function isDuplicateEmail(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; current instanceof Error && depth < 5; depth++) {
    const candidate = current as Error & {
      code?: unknown;
      constraint_name?: unknown;
    };
    if (
      candidate.code === "23505" &&
      String(candidate.constraint_name ?? "waitlist_entries_email_unique") ===
        "waitlist_entries_email_unique"
    ) {
      return true;
    }
    current = candidate.cause;
  }
  return false;
}

export async function POST(request: Request) {
  const clientKey = resolveClientKey(request.headers, {
    trustProxyHeaders: process.env.TRUST_PROXY_HEADERS,
    nodeEnv: process.env.NODE_ENV,
  });

  if (clientKey.mode === "unconfigured") {
    // Production without a trusted proxy boundary: fail closed and loudly
    // (once) instead of trusting spoofable headers or sharing one bucket
    // that a single client could block for everyone.
    if (!warnedUnconfigured) {
      warnedUnconfigured = true;
      console.error(
        "waitlist rate limiting is unconfigured: set TRUST_PROXY_HEADERS=true " +
          "when serving behind a proxy or platform that overwrites " +
          "X-Forwarded-For with the real client address (e.g. Vercel)",
      );
    }
    return NextResponse.json(
      {
        ok: false,
        error: "The waitlist is temporarily unavailable. Please try again later.",
      },
      { status: 503 },
    );
  }

  const bucketKey =
    clientKey.mode === "shared" ? "waitlist:shared" : `waitlist:${clientKey.key}`;
  const { allowed, retryAfterSeconds } = rateLimit(
    bucketKey,
    RATE_LIMIT,
    RATE_WINDOW_MS,
  );
  if (!allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many requests. Please try again in a minute." },
      { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request body." },
      { status: 400 },
    );
  }

  const payload = (body ?? {}) as Record<string, unknown>;
  const email = normalizeEmail(payload.email);
  const source = normalizeSource(payload.source);

  if (!email) {
    await recordLandingEvent("waitlist_error", source);
    return NextResponse.json(
      {
        ok: false,
        error: `Please enter a valid email address (up to ${MAX_EMAIL_LENGTH} characters).`,
      },
      { status: 400 },
    );
  }

  const name = parseName(payload.name);
  if (!name.ok) {
    await recordLandingEvent("waitlist_error", source);
    return NextResponse.json(
      { ok: false, error: name.error },
      { status: 400 },
    );
  }

  await recordLandingEvent("waitlist_submit", source);

  try {
    await db.insert(waitlistEntries).values({
      email,
      name: name.name,
      source,
    });
  } catch (error) {
    if (isDuplicateEmail(error)) {
      // Duplicate email: respond exactly like a fresh success so the
      // waitlist cannot be probed for existing addresses.
      await recordLandingEvent("waitlist_success", source);
      return NextResponse.json({ ok: true, message: SUCCESS_MESSAGE });
    }
    console.error("waitlist insert failed", {
      name: error instanceof Error ? error.name : typeof error,
    });
    await recordLandingEvent("waitlist_error", source);
    return NextResponse.json(
      { ok: false, error: "Something went wrong. Please try again shortly." },
      { status: 500 },
    );
  }

  await recordLandingEvent("waitlist_success", source);
  return NextResponse.json({ ok: true, message: SUCCESS_MESSAGE });
}
