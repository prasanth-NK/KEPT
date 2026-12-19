import { createHmac, randomUUID } from "node:crypto";
import { db } from "./db";
import type { Shop } from "./shops";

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

const PRIVATE_HOSTS =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|0\.0\.0\.0|\[::1\]|.*\.local|.*\.internal)$/i;

/**
 * Validate merchant outbound webhook URLs against SSRF targets.
 * Allows http://localhost and http://127.0.0.1 outside production for integration tests.
 */
export function isValidWebhookUrl(raw: string): boolean {
  const value = raw.trim();
  if (!value || value.length > 300) return false;
  try {
    const parsed = new URL(value);
    const isDevLocal =
      process.env.NODE_ENV !== "production" &&
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
    if (isDevLocal) return true;
    if (parsed.protocol !== "https:") return false;
    if (PRIVATE_HOSTS.test(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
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

async function deliverWebhookNow(
  shop: Pick<Shop, "id" | "slug" | "webhook_url" | "webhook_secret">,
  event: WebhookEventType,
  data: Record<string, unknown>,
): Promise<{ ok: boolean; statusCode: number | null; error: string | null }> {
  const url = shop.webhook_url?.trim();
  if (!url || !isValidWebhookUrl(url)) {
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

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);

  let statusCode: number | null = null;
  let ok = false;
  let error: string | null = null;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body,
      signal: controller.signal,
    });
    statusCode = res.status;
    ok = res.ok;
    if (!res.ok) error = `HTTP ${res.status}`;
  } catch (err) {
    error = err instanceof Error ? err.message : "Network request failed";
  } finally {
    clearTimeout(timer);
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
  if (!url || !isValidWebhookUrl(url)) return;
  void deliverWebhookNow(shop, event, data);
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
