type Bucket = { hits: number[] };

const MAX_BUCKETS = 10_000;

const buckets = new Map<string, Bucket>();

function evictExpired(now: number, windowMs: number) {
  for (const [key, bucket] of buckets) {
    if (bucket.hits.every((t) => now - t >= windowMs)) {
      buckets.delete(key);
    }
  }
}

export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const bucket = buckets.get(key) ?? { hits: [] };
  bucket.hits = bucket.hits.filter((t) => now - t < windowMs);
  const allowed = bucket.hits.length < limit;
  if (allowed) {
    bucket.hits.push(now);
    buckets.set(key, bucket);
  }
  if (buckets.size > MAX_BUCKETS) {
    evictExpired(now, windowMs);
    // Still over the cap: drop the oldest-inserted keys (Map preserves
    // insertion order) so the store stays bounded.
    while (buckets.size > MAX_BUCKETS) {
      const oldest = buckets.keys().next();
      if (oldest.done) break;
      buckets.delete(oldest.value);
    }
  }
  return { allowed, retryAfterSeconds: Math.ceil(windowMs / 1000) };
}
