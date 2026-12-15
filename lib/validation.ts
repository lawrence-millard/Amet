export const MAX_EMAIL_LENGTH = 254;
export const MAX_NAME_LENGTH = 100;
export const MAX_SOURCE_LENGTH = 50;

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

export function normalizeSource(raw: unknown): string {
  if (typeof raw !== "string") return "landing";
  const source = raw.trim().toLowerCase();
  if (source.length === 0 || source.length > MAX_SOURCE_LENGTH) {
    return "landing";
  }
  if (!/^[a-z0-9-]+$/.test(source)) return "landing";
  return source;
}
