import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import type { PlanPeriod } from "./plans";

/**
 * Dodo Payments. The app makes two calls: one to start a hosted checkout and
 * one to open the customer's own billing page. The webhook uses its own
 * signature check, so it works even when the app runs with the dev provider.
 *
 * Facts from the Dodo docs, read on 12 December 2026:
 * - POST /customers, POST /checkouts and POST /customers/{id}/customer-portal/session
 * - a test key starts with dodo_test_ and uses test.dodopayments.com
 * - webhooks follow Standard Webhooks: HMAC-SHA256 over
 *   "{webhook-id}.{webhook-timestamp}.{raw body}", base64, secret after whsec_
 */

const TEST_HOST = "https://test.dodopayments.com";
const LIVE_HOST = "https://live.dodopayments.com";

/** A public test secret. It only works when the app is not in production. */
export const DEV_WEBHOOK_KEY = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";

export type BillingResult = { ok: true; url: string } | { ok: false; error: string };
export type CheckoutInput = {
  shopId: string;
  email: string;
  period: PlanPeriod;
  returnUrl: string;
};

function apiKey(): string | null {
  const key = process.env.DODO_PAYMENTS_API_KEY?.trim();
  return key ? key : null;
}

function apiBase(key: string): string {
  const configured = process.env.DODO_API_BASE?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return key.startsWith("dodo_test_") ? TEST_HOST : LIVE_HOST;
}

function productFor(period: PlanPeriod): string | null {
  const name = period === "year" ? "DODO_PRODUCT_YEARLY" : "DODO_PRODUCT_MONTHLY";
  const value = process.env[name]?.trim();
  return value ? value : null;
}

async function post(
  base: string,
  path: string,
  body: unknown,
  key: string,
): Promise<Record<string, unknown>> {
  const response = await fetch(`${base}${path}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });

  const text = await response.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    json = {};
  }

  if (!response.ok) {
    const detail = typeof json.message === "string" ? json.message : `HTTP ${response.status}`;
    throw new Error(`Dodo said: ${detail}`);
  }
  return json;
}

/** Save the customer id before the redirect, so the webhook can find the shop. */
export async function saveDodoCustomer(shopId: string, customerId: string): Promise<void> {
  const pg = await db();
  await pg.query(
    `insert into shop_billing (shop_id, plan, status, provider, customer_id, updated_ms)
     values ($1, 'free', 'none', 'dodo', $2, $3)
     on conflict (shop_id) do update set
       provider = 'dodo',
       customer_id = excluded.customer_id,
       updated_ms = excluded.updated_ms`,
    [shopId, customerId, Date.now()],
  );
}

export async function dodoCheckout(input: CheckoutInput): Promise<BillingResult> {
  const key = apiKey();
  if (!key) return { ok: false, error: "Payments are not connected. Add the Dodo key first." };

  const product = productFor(input.period);
  if (!product) {
    return { ok: false, error: `The ${input.period} price is not set. Add its product id first.` };
  }

  const base = apiBase(key);
  try {
    const customer = await post(
      base,
      "/customers",
      { email: input.email, metadata: { shop_id: input.shopId } },
      key,
    );
    const customerId = typeof customer.customer_id === "string" ? customer.customer_id : "";
    if (!customerId) return { ok: false, error: "Dodo did not return a customer id." };

    await saveDodoCustomer(input.shopId, customerId);

    const returnUrl = new URL(input.returnUrl);
    returnUrl.searchParams.set("checkout", "done");

    const session = await post(
      base,
      "/checkouts",
      {
        product_cart: [{ product_id: product, quantity: 1 }],
        customer: { customer_id: customerId },
        return_url: returnUrl.toString(),
        cancel_url: input.returnUrl,
        metadata: { shop_id: input.shopId },
      },
      key,
    );

    const url = typeof session.checkout_url === "string" ? session.checkout_url : "";
    if (!url) return { ok: false, error: "Dodo did not return a checkout link." };
    return { ok: true, url };
  } catch (error) {
    console.error(
      "Dodo checkout failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return { ok: false, error: "The payment service did not answer. Try again." };
  }
}

export async function dodoPortal(input: {
  customerId: string | null;
  returnUrl: string;
}): Promise<BillingResult> {
  const key = apiKey();
  if (!key) return { ok: false, error: "Payments are not connected. Add the Dodo key first." };
  if (!input.customerId) {
    return { ok: false, error: "Finish a payment first, then the billing page opens." };
  }

  const path = `/customers/${encodeURIComponent(input.customerId)}/customer-portal/session?return_url=${encodeURIComponent(input.returnUrl)}`;
  try {
    const session = await post(apiBase(key), path, {}, key);
    const link = typeof session.link === "string" ? session.link : "";
    if (!link) return { ok: false, error: "Dodo did not return a billing link." };
    return { ok: true, url: link };
  } catch (error) {
    console.error(
      "Dodo portal failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return { ok: false, error: "The payment service did not answer. Try again." };
  }
}

/** The configured secret, or the public test secret outside production. */
function webhookKey(): string | null {
  const configured = process.env.DODO_PAYMENTS_WEBHOOK_KEY?.trim();
  if (configured) return configured;
  return process.env.NODE_ENV === "production" ? null : DEV_WEBHOOK_KEY;
}

function secretBytes(secret: string): Buffer | null {
  const raw = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  const bytes = Buffer.from(raw, "base64");
  return bytes.length > 0 ? bytes : null;
}

export type VerifiedEvent = { id: string; kind: string; payload: unknown };

/**
 * Check the Standard Webhooks headers and return the event. Any miss returns
 * null: a bad signature, an old timestamp, no secret or a broken body.
 */
export async function verifyDodoWebhook(
  raw: string,
  headers: Headers,
): Promise<VerifiedEvent | null> {
  const id = headers.get("webhook-id") ?? "";
  const timestamp = headers.get("webhook-timestamp") ?? "";
  const signature = headers.get("webhook-signature") ?? "";
  if (!id || !timestamp || !signature) return null;

  const seconds = Number(timestamp);
  if (!Number.isFinite(seconds)) return null;
  if (Math.abs(Date.now() / 1000 - seconds) > 300) return null;

  const secret = webhookKey();
  if (!secret) return null;
  const key = secretBytes(secret);
  if (!key) return null;

  const expected = createHmac("sha256", key)
    .update(`${id}.${timestamp}.${raw}`)
    .digest();

  for (const part of signature.split(" ")) {
    const value = part.trim();
    if (!value.startsWith("v1,")) continue;
    const given = Buffer.from(value.slice(3), "base64");
    if (given.length !== expected.length) continue;
    if (!timingSafeEqual(given, expected)) continue;

    try {
      const payload = JSON.parse(raw) as { type?: unknown };
      const kind = typeof payload.type === "string" ? payload.type : "";
      if (!kind) return null;
      return { id, kind, payload };
    } catch {
      return null;
    }
  }

  return null;
}
