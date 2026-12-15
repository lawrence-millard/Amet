import { NextResponse } from "next/server";

import { db } from "@/db";
import { waitlistEntries } from "@/db/schema";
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

// Forwarding headers are only trusted when the server runs behind a proxy
// that overwrites them with the real client address (e.g. the hosting
// platform). Otherwise a client-sent X-Forwarded-For would mint a fresh
// rate-limit bucket on every request.
const TRUST_PROXY_HEADERS = process.env.TRUST_PROXY_HEADERS === "true";

function clientIp(request: Request): string {
  if (TRUST_PROXY_HEADERS) {
    const forwarded = request.headers.get("x-forwarded-for");
    if (forwarded) {
      const first = forwarded.split(",")[0]?.trim();
      if (first) return first;
    }
    return request.headers.get("x-real-ip")?.trim() || "unknown";
  }
  return "shared";
}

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
  const ip = clientIp(request);
  const { allowed, retryAfterSeconds } = rateLimit(
    `waitlist:${ip}`,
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
  if (!email) {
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
    return NextResponse.json(
      { ok: false, error: name.error },
      { status: 400 },
    );
  }

  const source = normalizeSource(payload.source);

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
      return NextResponse.json({ ok: true, message: SUCCESS_MESSAGE });
    }
    console.error("waitlist insert failed", {
      name: error instanceof Error ? error.name : typeof error,
    });
    return NextResponse.json(
      { ok: false, error: "Something went wrong. Please try again shortly." },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true, message: SUCCESS_MESSAGE });
}
