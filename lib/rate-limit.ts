type Bucket = { hits: number[] };

const buckets = new Map<string, Bucket>();

export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const bucket = buckets.get(key) ?? { hits: [] };
  bucket.hits = bucket.hits.filter((t) => now - t < windowMs);
  const allowed = bucket.hits.length < limit;
  if (allowed) {
    bucket.hits.push(now);
  }
  buckets.set(key, bucket);
  return { allowed, retryAfterSeconds: Math.ceil(windowMs / 1000) };
}
