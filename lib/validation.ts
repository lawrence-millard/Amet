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

export function normalizeName(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "string") return null;
  const name = raw.trim();
  if (name.length === 0) return null;
  if (name.length > MAX_NAME_LENGTH) return null;
  return name;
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
