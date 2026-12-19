import { devSubscribe } from "./dev";
import { dodoCheckout, dodoPortal } from "./dodo";
import type { PlanPeriod } from "./plans";

export type CheckoutInput = {
  shopId: string;
  email: string;
  period: PlanPeriod;
  returnUrl: string;
};

export type BillingResult = { ok: true; url: string } | { ok: false; error: string };

/**
 * The small surface the app needs from a payment service. The dev provider
 * fills it with no network. Dodo fills it with its hosted checkout and its
 * customer portal. The webhook is always Dodo's, with its own signature check.
 */
export type BillingProvider = {
  id: "dodo" | "dev";
  checkout(input: CheckoutInput): Promise<BillingResult>;
  portal(input: { customerId: string | null; returnUrl: string }): Promise<BillingResult>;
};

/** Local test mode. The checkout sets the plan itself, with no payment. */
const dev: BillingProvider = {
  id: "dev",
  async checkout({ shopId, period, returnUrl }) {
    await devSubscribe(shopId, period);
    return { ok: true, url: `${returnUrl}?checkout=done` };
  },
  async portal({ returnUrl }) {
    return { ok: true, url: returnUrl };
  },
};

/**
 * Dodo when asked for it. Otherwise the dev provider, except in production,
 * where a missing setting must not become a free paid plan.
 */
export function billingProvider(): BillingProvider {
  if (process.env.NODE_ENV === "production") return dodo;
  const chosen = (process.env.BILLING_PROVIDER ?? "").trim().toLowerCase();
  if (chosen === "dev") return dev;
  if (chosen === "dodo") return dodo;
  return dev;
}

const dodo: BillingProvider = {
  id: "dodo",
  checkout: dodoCheckout,
  portal: dodoPortal,
};
