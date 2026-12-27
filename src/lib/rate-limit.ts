import { isIP } from "node:net";
import { db } from "./db";

/**
 * Shared database-backed fixed-window rate limiter and IP extractor.
 *
 * All server instances share Postgres/PGlite buckets so restarts and parallel
 * compute workers cannot reset or bypass rate limits and login lockouts.
 */
export type LimitResult = { ok: true } | { ok: false; retryAfter: number };

const MAX_KEY_LEN = 180;

function sanitizeKey(key: string): string {
  return key.slice(0, MAX_KEY_LEN);
}

/**
 * Record one attempt in a fixed window backed by `rate_limits`.
 * Returns `{ ok: true }` up to `max` calls per `windowMs`, then `{ ok: false, retryAfter }`.
 */
export async function take(
  key: string,
  max: number,
  windowMs: number,
  now = Date.now(),
): Promise<LimitResult> {
  const pg = await db();
  const safeKey = sanitizeKey(key);
  const nextReset = now + windowMs;

  const res = await pg.query<{ count: number; reset_ms: number }>(
    `insert into rate_limits (bucket_key, count, reset_ms)
     values ($1, 1, $2)
     on conflict (bucket_key) do update
       set count = case
             when rate_limits.reset_ms <= $3 then 1
             else rate_limits.count + 1
           end,
           reset_ms = case
             when rate_limits.reset_ms <= $3 then $2
             else rate_limits.reset_ms
           end
     returning count, reset_ms`,
    [safeKey, nextReset, now],
  );

  // Periodically clear expired buckets to keep the table compact.
  if (Math.random() < 0.02) {
    await pg.query("delete from rate_limits where reset_ms <= $1", [now]).catch(() => undefined);
  }

  const row = res.rows[0];
  if (!row) return { ok: true };
  if (Number(row.count) > max) {
    return {
      ok: false,
      retryAfter: Math.max(1, Math.ceil((Number(row.reset_ms) - now) / 1000)),
    };
  }
  return { ok: true };
}

/** Check whether a bucket has already reached its threshold without incrementing it. */
export async function isLimited(key: string, max: number, now = Date.now()): Promise<boolean> {
  return (await retryAfterFor(key, max, now)) > 0;
}

/** Remaining whole seconds until a full bucket resets, or 0 when not limited. */
export async function retryAfterFor(key: string, max: number, now = Date.now()): Promise<number> {
  const pg = await db();
  const res = await pg.query<{ count: number; reset_ms: number }>(
    "select count, reset_ms from rate_limits where bucket_key = $1",
    [sanitizeKey(key)],
  );
  const row = res.rows[0];
  if (!row || Number(row.reset_ms) <= now || Number(row.count) < max) return 0;
  return Math.max(1, Math.ceil((Number(row.reset_ms) - now) / 1000));
}

export async function clearLimit(key: string): Promise<void> {
  const pg = await db();
  await pg.query("delete from rate_limits where bucket_key = $1", [sanitizeKey(key)]);
}

function normalizeIpCandidate(raw: string): string | null {
  const value = raw.trim();
  if (!value || value.length > 80) return null;

  if (isIP(value)) return value;

  // Handle CloudFront's `[ipv6]:port` or `ipv4:port` format cleanly.
  if (value.startsWith("[")) {
    const close = value.indexOf("]");
    if (close > 1) {
      const inside = value.slice(1, close);
      if (isIP(inside)) return inside;
    }
    return null;
  }

  const lastColon = value.lastIndexOf(":");
  if (lastColon > 0 && value.indexOf(":") === lastColon) {
    const hostOnly = value.slice(0, lastColon);
    if (isIP(hostOnly)) return hostOnly;
  }

  return null;
}

function trustedProxyHops(): number {
  const raw = Number(process.env.TRUSTED_PROXY_HOPS ?? 1);
  if (!Number.isFinite(raw) || raw < 1) return 1;
  return Math.min(8, Math.floor(raw));
}

/**
 * Derive a client IP for rate limiting without trusting spoofable left-hand proxy headers.
 *
 * Uses the rightmost proxy-appended `x-forwarded-for` entry (configurable via
 * `TRUSTED_PROXY_HOPS` for multi-CDN chains on AWS CloudFront / Amplify),
 * falling back to CloudFront viewer address and `x-real-ip` only as validated IPs.
 */
export function clientIpFrom(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for") ?? "";
  if (forwarded) {
    const candidates = forwarded
      .split(",")
      .map((part) => normalizeIpCandidate(part))
      .filter((ip): ip is string => Boolean(ip));
    if (candidates.length > 0) {
      const index = Math.max(0, candidates.length - trustedProxyHops());
      return candidates[index];
    }
  }

  for (const header of ["cloudfront-viewer-address", "x-real-ip"]) {
    const value = headers.get(header);
    if (!value) continue;
    const ip = normalizeIpCandidate(value);
    if (ip) return ip;
  }

  return "local";
}
