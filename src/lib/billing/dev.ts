import { db } from "@/lib/db";
import type { PlanPeriod } from "./plans";

const DAY_MS = 86_400_000;

/**
 * The local payment provider. It does the work of a checkout in one call with
 * no network, so the check can subscribe, cancel and expire the same shop
 * again and again. The real provider is Dodo, in slice 8.2.3.
 *
 * The numbers are the app's own: a month is 30 days, a year is 365. A real
 * provider sends its own period end, and that value wins.
 *
 * It stores no amount or currency. The prices shown come from plans.ts:
 * GBP 19.00 a month or GBP 190.00 a year, plus VAT. With Dodo, the two
 * products in env must be set to those amounts in GBP, tax-exclusive.
 */
export function devPeriodEnd(period: PlanPeriod, now = Date.now()): number {
  return now + (period === "year" ? 365 * DAY_MS : 30 * DAY_MS);
}

/** Turn on Unlimited with a period end. No payment is taken. */
export async function devSubscribe(shopId: string, period: PlanPeriod): Promise<number> {
  const pg = await db();
  const now = Date.now();
  const end = devPeriodEnd(period, now);
  await pg.query(
    `insert into shop_billing
       (shop_id, plan, status, provider, customer_id, subscription_id, price_id,
        current_period_end_ms, grace_until_ms, cancel_at_period_end, comped, updated_ms)
     values ($1, 'unlimited', 'active', 'dev', $2, $3, $4, $5, null, false, false, $6)
     on conflict (shop_id) do update set
       plan = 'unlimited',
       status = 'active',
       provider = 'dev',
       customer_id = excluded.customer_id,
       subscription_id = excluded.subscription_id,
       price_id = excluded.price_id,
       current_period_end_ms = excluded.current_period_end_ms,
       grace_until_ms = null,
       cancel_at_period_end = false,
       comped = false,
       updated_ms = excluded.updated_ms`,
    [shopId, `dev_cus_${shopId}`, `dev_sub_${shopId}_${now.toString(36)}`, `dev_${period}`, end, now],
  );
  return end;
}

/** Cancel at the period end. The plan keeps working until then. */
export async function devCancel(shopId: string): Promise<void> {
  const pg = await db();
  await pg.query(
    `update shop_billing
        set status = 'cancelled', cancel_at_period_end = true, updated_ms = $2
      where shop_id = $1 and plan = 'unlimited'`,
    [shopId, Date.now()],
  );
}

/** The paid period is over. Back to Free, so the free meter decides the pause. */
export async function devExpire(shopId: string): Promise<void> {
  const pg = await db();
  await pg.query(
    `update shop_billing
        set plan = 'free',
            status = 'expired',
            customer_id = null,
            subscription_id = null,
            price_id = null,
            current_period_end_ms = null,
            grace_until_ms = null,
            cancel_at_period_end = false,
            comped = false,
            updated_ms = $2
      where shop_id = $1`,
    [shopId, Date.now()],
  );
}
