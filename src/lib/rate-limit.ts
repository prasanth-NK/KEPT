/**
 * A small fixed-window limiter for one server process.
 *
 * It stops a script that hammers signup, join or a demo endpoint. The counts
 * live in memory, so a second instance starts with empty buckets. Move this to
 * Redis or Postgres before the app runs more than one process.
 */
type Bucket = { count: number; resetMs: number };

const buckets = new Map<string, Bucket>();
const MAX_KEYS = 20_000;

export type LimitResult = { ok: true } | { ok: false; retryAfter: number };

export function take(key: string, max: number, windowMs: number, now = Date.now()): LimitResult {
  if (buckets.size > MAX_KEYS) prune(now);

  const bucket = buckets.get(key);
  if (!bucket || now >= bucket.resetMs) {
    buckets.set(key, { count: 1, resetMs: now + windowMs });
    return { ok: true };
  }
  if (bucket.count >= max) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((bucket.resetMs - now) / 1000)) };
  }
  bucket.count += 1;
  return { ok: true };
}

/**
 * The address to count against. Fly sets fly-client-ip itself. If a proxy only
 * sets x-forwarded-for, use the last value (the one the proxy added), not the
 * first value a client can forge. Without a header, every request on the
 * machine shares one bucket.
 */
export function clientIpFrom(headers: Headers): string {
  const fly = headers.get("fly-client-ip")?.trim();
  if (fly) return fly;
  const forwarded = headers.get("x-forwarded-for") ?? "";
  const parts = forwarded.split(",").map((part) => part.trim()).filter(Boolean);
  if (parts.length > 0) return parts[parts.length - 1];
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;
  return "local";
}

/** Drop buckets whose window has ended, so the map cannot grow forever. */
function prune(now: number) {
  for (const [key, bucket] of buckets) {
    if (now >= bucket.resetMs) buckets.delete(key);
  }
}
