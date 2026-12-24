import { createHmac, randomUUID } from "node:crypto";
import { db } from "./db";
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
  statusCode: number | null;
  ok: boolean;
  error: string | null;
}) {
  try {
    const pg = await db();
    await pg.query(
      `insert into webhook_deliveries (id, shop_id, event, target_url, status_code, ok, error, created_ms)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        randomUUID(),
        input.shopId,
        input.event,
        input.targetUrl,
        input.statusCode,
        input.ok,
        input.error,
        Date.now(),
      ],
    );
  } catch {
    // Delivery log failures should never impact request handling.
  }
}

/**
 * Send one webhook now and record the result in the delivery log.
 *
 * Self-contained: it takes the shop's saved webhook settings and the event,
 * checks the destination again, sends, logs, and returns the outcome. It can
 * be called from a request or from a background job. It never throws because
 * of the destination or the network.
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

  const body = JSON.stringify({
    id: randomUUID(),
    event,
    shopSlug: shop.slug,
    occurredAtMs: Date.now(),
    data,
  });

  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-kept-event": event,
  };

  if (shop.webhook_secret?.trim()) {
    const sig = createHmac("sha256", shop.webhook_secret.trim()).update(body).digest("hex");
    headers["x-kept-signature"] = `sha256=${sig}`;
  }

  const deadlineAt = Date.now() + WEBHOOK_TIMEOUT_MS;
  let statusCode: number | null = null;
  let ok = false;
  let error: string | null = null;

  // Check again at every delivery: DNS or the rules may have changed since saving.
  const destination = await checkWebhookDestination(url, {
    resolver: options.resolver,
    timeoutMs: WEBHOOK_TIMEOUT_MS,
  });
  if (!destination.ok) {
    error = destination.reason;
  } else {
    const result = await postToCheckedDestination(destination, headers, body, deadlineAt);
    statusCode = result.statusCode;
    ok = result.ok;
    error = result.error;
  }

  await logWebhookDelivery({
    shopId: shop.id,
    event,
    targetUrl: url,
    statusCode,
    ok,
    error,
  });

  return { ok, statusCode, error };
}

/**
 * Fire-and-forget outbound shop webhook so merchants can connect Kept loyalty events
 * to Zapier, POS tools, or external CRMs without blocking counter latency.
 */
export function emitShopWebhook(
  shop: Pick<Shop, "id" | "slug" | "webhook_url" | "webhook_secret">,
  event: WebhookEventType,
  data: Record<string, unknown>,
): void {
  const url = shop.webhook_url?.trim();
  if (!url) return;
  void deliverWebhookNow(shop, event, data).catch(() => {
    // A webhook failure must never affect the shop action that triggered it.
  });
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
