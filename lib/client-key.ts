export type ClientKey =
  | { mode: "trusted"; key: string }
  | { mode: "shared" }
  | { mode: "unconfigured" };

// Resolves the rate-limit bucket key for a request.
//
// - TRUST_PROXY_HEADERS=true: per-client keys from forwarding headers. Only
//   valid behind a proxy or platform that OVERWRITES X-Forwarded-For with
//   the real client address (e.g. Vercel); an appending proxy would let
//   clients mint buckets.
// - Unset in production: fail closed ("unconfigured") rather than silently
//   trusting spoofable headers or collapsing all visitors into one bucket
//   that a single client could block.
// - Unset in development: one shared bucket; client-sent forwarding headers
//   are ignored.
export function resolveClientKey(
  headers: Headers,
  env: { trustProxyHeaders?: string; nodeEnv?: string },
): ClientKey {
  if (env.trustProxyHeaders === "true") {
    const forwarded = headers.get("x-forwarded-for");
    if (forwarded) {
      const first = forwarded.split(",")[0]?.trim();
      if (first) return { mode: "trusted", key: first };
    }
    return {
      mode: "trusted",
      key: headers.get("x-real-ip")?.trim() || "unknown",
    };
  }
  if ((env.nodeEnv ?? "development") === "production") {
    return { mode: "unconfigured" };
  }
  return { mode: "shared" };
}
