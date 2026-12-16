import { isSummaryLanguage, type SummaryLanguage } from "./summary-options";

export const MAX_EMAIL_LENGTH = 254;
export const MAX_NAME_LENGTH = 100;
export const MAX_SOURCE_LENGTH = 50;
export const MAX_QUESTION_LENGTH = 2_000;
export const MAX_CUSTOM_HEADINGS = 10;
export const MAX_CUSTOM_HEADING_LENGTH = 100;
export const MAX_PRIVATE_NOTES_LENGTH = 10_000;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  if (email.length === 0 || email.length > MAX_EMAIL_LENGTH) return null;
  if (!EMAIL_PATTERN.test(email)) return null;
  if (email.includes("..") || email.startsWith(".") || email.endsWith(".")) {
    return null;
  }
  return email;
}

export type ParsedName =
  | { ok: true; name: string | null }
  | { ok: false; error: string };

// An absent, null, or blank name is a valid "no name"; only a non-string
// value or an over-length name is rejected. This mirrors the browser form,
// which always includes the optional field even when untouched.
export function parseName(raw: unknown): ParsedName {
  if (raw === undefined || raw === null) return { ok: true, name: null };
  if (typeof raw !== "string") {
    return { ok: false, error: "Name must be a string." };
  }
  const name = raw.trim();
  if (name.length === 0) return { ok: true, name: null };
  if (name.length > MAX_NAME_LENGTH) {
    return {
      ok: false,
      error: `Name must be ${MAX_NAME_LENGTH} characters or fewer.`,
    };
  }
  return { ok: true, name };
}

export type ParsedQuestion =
  | { ok: true; question: string }
  | { ok: false; error: string };

export function parseQuestion(raw: unknown): ParsedQuestion {
  if (typeof raw !== "string" || !raw.trim()) {
    return { ok: false, error: "Question is required." };
  }
  const question = raw.trim();
  if (question.length > MAX_QUESTION_LENGTH) {
    return {
      ok: false,
      error: `Question must be ${MAX_QUESTION_LENGTH} characters or fewer.`,
    };
  }
  return { ok: true, question };
}

export type ParsedCustomHeadings =
  | { ok: true; headings: string[] | undefined }
  | { ok: false; error: string };

export function parseCustomHeadings(raw: unknown): ParsedCustomHeadings {
  if (raw === undefined) return { ok: true, headings: undefined };
  if (!Array.isArray(raw) || raw.length > MAX_CUSTOM_HEADINGS) {
    return {
      ok: false,
      error: `Headings must be an array of at most ${MAX_CUSTOM_HEADINGS} strings.`,
    };
  }

  const headings: string[] = [];
  for (const value of raw) {
    if (typeof value !== "string" || !value.trim()) {
      return { ok: false, error: "Each heading must be a non-empty string." };
    }
    const heading = value.trim();
    if (heading.length > MAX_CUSTOM_HEADING_LENGTH) {
      return {
        ok: false,
        error: `Each heading must be ${MAX_CUSTOM_HEADING_LENGTH} characters or fewer.`,
      };
    }
    headings.push(heading);
  }
  return { ok: true, headings };
}

export type ParsedPrivateNotes =
  | { ok: true; privateNotes: string | null }
  | { ok: false; error: string };

export function parsePrivateNotes(raw: unknown): ParsedPrivateNotes {
  if (raw === undefined || raw === null) return { ok: true, privateNotes: null };
  if (typeof raw !== "string") {
    return { ok: false, error: "Private notes must be a string." };
  }
  const privateNotes = raw.trim();
  if (privateNotes.length > MAX_PRIVATE_NOTES_LENGTH) {
    return {
      ok: false,
      error: `Private notes must be ${MAX_PRIVATE_NOTES_LENGTH} characters or fewer.`,
    };
  }
  return { ok: true, privateNotes: privateNotes || null };
}

export type ParsedSummaryLanguage =
  | { ok: true; summaryLanguage: SummaryLanguage | undefined }
  | { ok: false; error: string };

export function parseSummaryLanguage(raw: unknown): ParsedSummaryLanguage {
  if (raw === undefined) return { ok: true, summaryLanguage: undefined };
  if (!isSummaryLanguage(raw)) {
    return { ok: false, error: "Choose a supported summary output language." };
  }
  return { ok: true, summaryLanguage: raw };
}

export type ParsedTemplateId =
  | { ok: true; templateId: string | null }
  | { ok: false; error: string };

export function parseTemplateId(raw: unknown): ParsedTemplateId {
  if (raw === undefined || raw === null || raw === "") {
    return { ok: true, templateId: null };
  }
  if (
    typeof raw !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(raw)
  ) {
    return { ok: false, error: "Summary template id is invalid." };
  }
  return { ok: true, templateId: raw };
}

// Funnel events the landing page records. The fixed list keeps the
// landing_events table to known names, so a typo'd or malicious event from a
// client is dropped instead of polluting the funnel. Client-side beacons may
// only report the observation events; submits, successes, and errors are
// counted server-side by the waitlist route, which cannot be skipped.
const CLIENT_EVENTS = [
  "waitlist_view",
  "waitlist_engage",
  "waitlist_cta_click",
] as const;

const SERVER_EVENTS = [
  "waitlist_submit",
  "waitlist_success",
  "waitlist_error",
] as const;

const LANDING_EVENTS = [...CLIENT_EVENTS, ...SERVER_EVENTS] as const;

export type LandingEvent = (typeof LANDING_EVENTS)[number];

export function normalizeClientEvent(raw: unknown): LandingEvent | null {
  const event = normalizeEvent(raw);
  return event && (CLIENT_EVENTS as readonly string[]).includes(event)
    ? event
    : null;
}

export function normalizeEvent(raw: unknown): LandingEvent | null {
  if (typeof raw !== "string") return null;
  const event = raw.trim().toLowerCase();
  return (LANDING_EVENTS as readonly string[]).includes(event)
    ? (event as LandingEvent)
    : null;
}

export function normalizeSource(raw: unknown): string {
  if (typeof raw !== "string") return "landing";
  const source = raw.trim().toLowerCase();
  if (source.length === 0 || source.length > MAX_SOURCE_LENGTH) {
    return "landing";
  }
  if (!/^[a-z0-9-]+$/.test(source)) return "landing";
  return source;
}
