import { randomUUID } from "node:crypto";
import { db, type Queryable } from "@/lib/db";
import type { VerifiedEvent } from "./dodo";

const DAY_MS = 86_400_000;
const GRACE_MS = 3 * DAY_MS;

type SubscriptionData = {
  subscription_id?: unknown;
  customer?: { customer_id?: unknown } | null;
  product_id?: unknown;
  next_billing_date?: unknown;
  cancel_at_next_billing_date?: unknown;
  past_due_ends_at?: unknown;
  metadata?: Record<string, unknown> | null;
};

export type ApplyResult = { duplicate: boolean; shopId: string | null; kind: string };

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function toMs(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

type Fields = {
  subscriptionId: string | null;
  customerId: string | null;
  productId: string | null;
  periodEnd: number | null;
  cancelAtEnd: boolean | null;
  pastDueEnd: number | null;
};

async function applyEvent(
  tx: Queryable,
  kind: string,
  shopId: string,
  fields: Fields,
  now: number,
): Promise<void> {
  const { subscriptionId, customerId, productId, periodEnd, cancelAtEnd, pastDueEnd } = fields;

  // A shop with no billing row may still be named by its customer metadata.
  await tx.query(
    `insert into shop_billing (shop_id, plan, status, provider, updated_ms)
     values ($1, 'free', 'none', 'dodo', $2)
     on conflict (shop_id) do nothing`,
    [shopId, now],
  );

  if (kind === "subscription.active" || kind === "subscription.renewed") {
    await tx.query(
      `update shop_billing
          set plan = 'unlimited', status = 'active', provider = 'dodo',
              subscription_id = coalesce($2, subscription_id),
              customer_id = coalesce($3, customer_id),
              price_id = coalesce($4, price_id),
              current_period_end_ms = coalesce($5, current_period_end_ms),
              grace_until_ms = null,
              cancel_at_period_end = $6,
              comped = false,
              updated_ms = $7
        where shop_id = $1`,
      [shopId, subscriptionId, customerId, productId, periodEnd, cancelAtEnd ?? false, now],
    );
    return;
  }

  if (kind === "subscription.updated") {
    await tx.query(
      `update shop_billing
          set provider = 'dodo',
              subscription_id = coalesce($2, subscription_id),
              customer_id = coalesce($3, customer_id),
              price_id = coalesce($4, price_id),
              current_period_end_ms = coalesce($5, current_period_end_ms),
              cancel_at_period_end = coalesce($6, cancel_at_period_end),
              updated_ms = $7
        where shop_id = $1`,
      [shopId, subscriptionId, customerId, productId, periodEnd, cancelAtEnd, now],
    );
    return;
  }

  if (kind === "subscription.cancelled") {
    await tx.query(
      `update shop_billing
          set plan = 'unlimited', status = 'cancelled', provider = 'dodo',
              subscription_id = coalesce($2, subscription_id),
              customer_id = coalesce($3, customer_id),
              price_id = coalesce($4, price_id),
              current_period_end_ms = coalesce($5, current_period_end_ms),
              cancel_at_period_end = true,
              comped = false,
              updated_ms = $6
        where shop_id = $1`,
      [shopId, subscriptionId, customerId, productId, periodEnd, now],
    );
    return;
  }

  if (kind === "subscription.expired") {
    await tx.query(
      `update shop_billing
          set plan = 'free', status = 'expired', provider = 'dodo',
              customer_id = coalesce($2, customer_id),
              subscription_id = coalesce($3, subscription_id),
              price_id = coalesce($4, price_id),
              current_period_end_ms = null,
              grace_until_ms = null,
              cancel_at_period_end = false,
              comped = false,
              updated_ms = $5
        where shop_id = $1`,
      [shopId, customerId, subscriptionId, productId, now],
    );
    return;
  }

  if (kind === "subscription.past_due") {
    const grace = pastDueEnd ?? (periodEnd ?? now) + GRACE_MS;
    await tx.query(
      `update shop_billing
          set plan = 'unlimited', status = 'past_due', provider = 'dodo',
              subscription_id = coalesce($2, subscription_id),
              customer_id = coalesce($3, customer_id),
              price_id = coalesce($4, price_id),
              current_period_end_ms = coalesce($5, current_period_end_ms),
              grace_until_ms = greatest(coalesce(grace_until_ms, 0), $6::double precision),
              cancel_at_period_end = coalesce($7, cancel_at_period_end),
              comped = false,
              updated_ms = $8
        where shop_id = $1`,
      [shopId, subscriptionId, customerId, productId, periodEnd, grace, cancelAtEnd, now],
    );
    return;
  }

  if (kind === "subscription.on_hold" || kind === "subscription.paused") {
    const end = periodEnd ?? now;
    await tx.query(
      `update shop_billing
          set plan = 'unlimited', status = 'past_due', provider = 'dodo',
              subscription_id = coalesce($2, subscription_id),
              customer_id = coalesce($3, customer_id),
              price_id = coalesce($4, price_id),
              current_period_end_ms = coalesce($5, current_period_end_ms),
              grace_until_ms = greatest(coalesce(grace_until_ms, 0), $6::double precision),
              comped = false,
              updated_ms = $7
        where shop_id = $1`,
      [shopId, subscriptionId, customerId, productId, periodEnd, end + GRACE_MS, now],
    );
    return;
  }

  if (kind === "subscription.unpaused") {
    await tx.query(
      `update shop_billing
          set plan = 'unlimited', status = 'active', provider = 'dodo',
              subscription_id = coalesce($2, subscription_id),
              customer_id = coalesce($3, customer_id),
              price_id = coalesce($4, price_id),
              current_period_end_ms = coalesce($5, current_period_end_ms),
              grace_until_ms = null,
              cancel_at_period_end = $6,
              comped = false,
              updated_ms = $7
        where shop_id = $1`,
      [shopId, subscriptionId, customerId, productId, periodEnd, cancelAtEnd ?? false, now],
    );
    return;
  }

  if (kind === "subscription.failed") {
    await tx.query(
      `update shop_billing
          set plan = 'free', status = 'none', provider = 'dodo',
              customer_id = coalesce($2, customer_id),
              grace_until_ms = null,
              cancel_at_period_end = false,
              comped = false,
              updated_ms = $3
        where shop_id = $1`,
      [shopId, customerId, now],
    );
  }

  // Any other kind is stored and changes no plan.
}

/**
 * Store the event first, then apply it, in one transaction. A repeat of the
 * same (provider, event_id) returns a duplicate and changes nothing.
 */
export async function applySubscriptionEvent(event: VerifiedEvent): Promise<ApplyResult> {
  const payload = event.payload as { data?: SubscriptionData } | null;
  const data = (payload?.data ?? {}) as SubscriptionData;
  const now = Date.now();

  const fields: Fields = {
    subscriptionId: text(data.subscription_id),
    customerId: text(data.customer?.customer_id),
    productId: text(data.product_id),
    periodEnd: toMs(data.next_billing_date),
    cancelAtEnd:
      typeof data.cancel_at_next_billing_date === "boolean"
        ? data.cancel_at_next_billing_date
        : null,
    pastDueEnd: toMs(data.past_due_ends_at),
  };
  const metadataShop = text(data.metadata?.shop_id);

  const pg = await db();
  return pg.transaction(async (tx): Promise<ApplyResult> => {
    const inserted = await tx.query<{ id: string }>(
      `insert into billing_events (id, provider, event_id, kind, shop_id, payload, created_ms)
       values ($1, 'dodo', $2, $3, null, $4::jsonb, $5)
       on conflict (provider, event_id) do nothing
       returning id`,
      [randomUUID(), event.id, event.kind, JSON.stringify(event.payload), now],
    );

    if (inserted.rows.length === 0) {
      return { duplicate: true, shopId: null, kind: event.kind };
    }

    let row: { shop_id: string } | undefined;
    if (fields.subscriptionId) {
      row = (
        await tx.query<{ shop_id: string }>(
          "select shop_id from shop_billing where subscription_id = $1",
          [fields.subscriptionId],
        )
      ).rows[0];
    }
    if (!row && fields.customerId) {
      row = (
        await tx.query<{ shop_id: string }>(
          "select shop_id from shop_billing where customer_id = $1",
          [fields.customerId],
        )
      ).rows[0];
    }
    if (!row && metadataShop) {
      row = (
        await tx.query<{ shop_id: string }>(
          "select id as shop_id from shops where id = $1",
          [metadataShop],
        )
      ).rows[0];
    }

    if (!row) return { duplicate: false, shopId: null, kind: event.kind };

    const shopId = row.shop_id;
    await tx.query(
      "update billing_events set shop_id = $1 where provider = 'dodo' and event_id = $2",
      [shopId, event.id],
    );
    await applyEvent(tx, event.kind, shopId, fields, now);

    return { duplicate: false, shopId, kind: event.kind };
  });
}
