import { createHmac, randomUUID } from "node:crypto";
import { db } from "./db";
import { wakeWorker } from "./messages/wake";
import type { Shop } from "./shops";
import {
  checkWebhookDestination,
  checkWebhookUrlSyntax,
  postToCheckedDestination,
  WEBHOOK_TIMEOUT_MS,
  type Resolver,
} from "./webhook-destination";

export type WebhookEventType = "member.joined" | "visit.stamped" | "reward.redeemed" | "webhook.test";

export type WebhookDeliveryRow = {
  id: string;
  event: string;
  targetUrl: string;
  statusCode: number | null;
  ok: boolean;
  error: string | null;
  createdMs: number;
};

type WebhookJobRow = {
  id: string;
  shop_id: string;
  event: string;
  target_url: string;
  payload: Record<string, unknown>;
  attempts: number;
};

const MAX_WEBHOOK_ATTEMPTS = 3;
const RETRY_DELAYS_MS = [30_000, 120_000];

/**
 * Check a webhook URL when a shop saves it: the URL text must be allowed and
 * the host must resolve only to public internet addresses.
 */
export async function validateWebhookUrlForSave(
  raw: string,
  options: { resolver?: Resolver } = {},
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const checked = await checkWebhookDestination(raw, options);
  return checked.ok ? { ok: true } : { ok: false, reason: checked.reason };
}

/** Text-only check, without DNS. Kept for callers that only need the URL shape. */
export function isValidWebhookUrl(raw: string): boolean {
  return checkWebhookUrlSyntax(raw).ok;
}

async function logWebhookDelivery(input: {
  shopId: string;
  event: string;
  targetUrl: string;
  payload: Record<string, unknown>;
  statusCode: number | null;
  ok: boolean;
  error: string | null;
}) {
  const now = Date.now();
  try {
    const pg = await db();
    await pg.query(
      `insert into webhook_deliveries
         (id, shop_id, event, target_url, payload, status, attempts, status_code, ok, error, created_ms, sent_ms)
       values ($1, $2, $3, $4, $5::jsonb, $6, 1, $7, $8, $9, $10, $11)`,
      [
        randomUUID(),
        input.shopId,
        input.event,
        input.targetUrl,
        JSON.stringify(input.payload),
        input.ok ? "sent" : "failed",
        input.statusCode,
        input.ok,
        input.error,
        now,
        input.ok ? now : null,
      ],
    );
  } catch {
    // Delivery log failures should never impact request handling.
  }
}

async function postWebhookPayload(
  url: string,
  secret: string | null | undefined,
  event: string,
  payload: Record<string, unknown>,
  options: { resolver?: Resolver } = {},
): Promise<{ ok: boolean; statusCode: number | null; error: string | null }> {
  const body = JSON.stringify(payload);
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-kept-event": event,
  };
  if (secret?.trim()) {
    const sig = createHmac("sha256", secret.trim()).update(body).digest("hex");
    headers["x-kept-signature"] = `sha256=${sig}`;
  }

  const deadlineAt = Date.now() + WEBHOOK_TIMEOUT_MS;
  // Re-check destination before every delivery in case DNS or rules changed.
  const destination = await checkWebhookDestination(url, {
    resolver: options.resolver,
    timeoutMs: WEBHOOK_TIMEOUT_MS,
  });
  if (!destination.ok) {
    return { ok: false, statusCode: null, error: destination.reason };
  }
  return postToCheckedDestination(destination, headers, body, deadlineAt);
}

/**
 * Send one webhook now and record the outcome immediately in the delivery log.
 * Used by test pings and synchronous validation checks.
 */
export async function deliverWebhookNow(
  shop: Pick<Shop, "id" | "slug" | "webhook_url" | "webhook_secret">,
  event: WebhookEventType,
  data: Record<string, unknown>,
  options: { resolver?: Resolver } = {},
): Promise<{ ok: boolean; statusCode: number | null; error: string | null }> {
  const url = shop.webhook_url?.trim();
  if (!url) {
    return { ok: false, statusCode: null, error: "Invalid or missing webhook URL." };
  }

  const payload = {
    id: randomUUID(),
    event,
    shopSlug: shop.slug,
    occurredAtMs: Date.now(),
    data,
  };

  const result = await postWebhookPayload(url, shop.webhook_secret, event, payload, options);

  await logWebhookDelivery({
    shopId: shop.id,
    event,
    targetUrl: url,
    payload,
    statusCode: result.statusCode,
    ok: result.ok,
    error: result.error,
  });

  return result;
}

/**
 * Persist an outbound merchant webhook job so it survives process freezes and
 * runs through the claimed job queue instead of an unawaited background promise.
 */
export async function emitShopWebhook(
  shop: Pick<Shop, "id" | "slug" | "webhook_url" | "webhook_secret">,
  event: WebhookEventType,
  data: Record<string, unknown>,
): Promise<void> {
  const url = shop.webhook_url?.trim();
  if (!url) return;

  const now = Date.now();
  const payload = {
    id: randomUUID(),
    event,
    shopSlug: shop.slug,
    occurredAtMs: now,
    data,
  };

  try {
    const pg = await db();
    await pg.query(
      `insert into webhook_deliveries
         (id, shop_id, event, target_url, payload, status, attempts, next_try_ms, ok, created_ms)
       values ($1, $2, $3, $4, $5::jsonb, 'pending', 0, $6, false, $6)`,
      [randomUUID(), shop.id, event, url, JSON.stringify(payload), now],
    );
    if (process.env.NODE_ENV !== "production") {
      wakeWorker();
    }
  } catch {
    // Queue failures must never fail counter stamps, redemptions, or member joins.
  }
}

/** Claim and send due webhook jobs with bounded retries. */
export async function runDueWebhookJobs(
  now = Date.now(),
  options: { resolver?: Resolver } = {},
): Promise<{ sent: number; retried: number; failed: number }> {
  const pg = await db();
  await pg.query(
    `update webhook_deliveries
        set status = 'pending', sending_ms = null, next_try_ms = $1
      where status = 'sending'
        and (sending_ms is null or sending_ms < $2)`,
    [now, now - 3 * 60_000],
  );

  const due = await pg.query<{ id: string }>(
    `select id from webhook_deliveries
      where status = 'pending'
        and coalesce(next_try_ms, created_ms) <= $1
      order by coalesce(next_try_ms, created_ms) asc, created_ms asc
      limit 20`,
    [now],
  );

  let sent = 0;
  let retried = 0;
  let failed = 0;

  for (const row of due.rows) {
    const claimed = await pg.query<WebhookJobRow>(
      `update webhook_deliveries
          set status = 'sending', attempts = attempts + 1, sending_ms = $2
        where id = $1 and status = 'pending'
        returning id, shop_id, event, target_url, payload, attempts`,
      [row.id, Date.now()],
    );
    const job = claimed.rows[0];
    if (!job) continue;

    const shopRes = await pg.query<Pick<Shop, "id" | "slug" | "webhook_url" | "webhook_secret">>(
      "select id, slug, webhook_url, webhook_secret from shops where id = $1",
      [job.shop_id],
    );
    const shop = shopRes.rows[0] ?? null;
    const targetUrl = shop?.webhook_url?.trim() || job.target_url;
    if (!targetUrl) {
      await pg.query(
        `update webhook_deliveries
            set status = 'failed', ok = false, error = 'Missing webhook URL.', sending_ms = null, next_try_ms = null
          where id = $1`,
        [job.id],
      );
      failed += 1;
      continue;
    }

    const result = await postWebhookPayload(
      targetUrl,
      shop?.webhook_secret,
      job.event,
      job.payload,
      options,
    );

    if (result.ok) {
      await pg.query(
        `update webhook_deliveries
            set status = 'sent', ok = true, status_code = $2, error = null,
                sending_ms = null, next_try_ms = null, sent_ms = $3
          where id = $1`,
        [job.id, result.statusCode, Date.now()],
      );
      sent += 1;
      continue;
    }

    const attempts = Number(job.attempts);
    if (attempts < MAX_WEBHOOK_ATTEMPTS) {
      const delay = RETRY_DELAYS_MS[Math.min(attempts - 1, RETRY_DELAYS_MS.length - 1)] ?? 120_000;
      await pg.query(
        `update webhook_deliveries
            set status = 'pending', ok = false, status_code = $2, error = $3,
                sending_ms = null, next_try_ms = $4
          where id = $1`,
        [job.id, result.statusCode, result.error, Date.now() + delay],
      );
      retried += 1;
    } else {
      await pg.query(
        `update webhook_deliveries
            set status = 'failed', ok = false, status_code = $2, error = $3,
                sending_ms = null, next_try_ms = null
          where id = $1`,
        [job.id, result.statusCode, result.error],
      );
      failed += 1;
    }
  }

  return { sent, retried, failed };
}

/** Explicit test ping triggered from /counter/shop. */
export async function sendTestWebhook(
  shop: Pick<Shop, "id" | "slug" | "webhook_url" | "webhook_secret">,
) {
  return deliverWebhookNow(shop, "webhook.test", {
    message: "Test ping from Kept.",
    sample: true,
  });
}

export async function listWebhookDeliveries(
  shopId: string,
  limit = 6,
): Promise<WebhookDeliveryRow[]> {
  const pg = await db();
  const res = await pg.query<WebhookDeliveryRow>(
    `select id,
            event,
            target_url as "targetUrl",
            status_code as "statusCode",
            ok,
            error,
            created_ms as "createdMs"
       from webhook_deliveries
      where shop_id = $1
      order by created_ms desc
      limit $2`,
    [shopId, limit],
  );
  return res.rows;
}
