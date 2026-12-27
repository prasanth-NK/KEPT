import { db, type Queryable } from "@/lib/db";
import { FREE_VISITS } from "./plans";

/**
 * The free meter. One staff visit is one stamp, on every card kind. Joins,
 * rewards and bonus stamps do not use the allowance.
 *
 * A shop with no billing row is on the free plan. A comped shop is a demo or
 * seed shop: Unlimited, no provider, never paused.
 */
export type BillingStatus = "none" | "active" | "past_due" | "cancelled" | "expired";
export type AllowanceReason = "ok" | "allowance_used" | "plan_inactive";

export type Allowance = {
  plan: "free" | "unlimited";
  status: BillingStatus;
  comped: boolean;
  used: number;
  /** Null on Unlimited. */
  limit: number | null;
  left: number | null;
  paused: boolean;
  reason: AllowanceReason;
  renewsMs: number | null;
  /** The last day of access when a payment failed. */
  graceMs: number | null;
  cancelAtPeriodEnd: boolean;
  /** The payment service's customer id, once a checkout starts. */
  customerId: string | null;
};

type BillingRow = {
  plan: "free" | "unlimited";
  status: BillingStatus;
  comped: boolean;
  current_period_end_ms: number | null;
  grace_until_ms: number | null;
  cancel_at_period_end: boolean;
  customer_id: string | null;
};

export async function allowanceFor(
  shopId: string,
  exec?: Queryable,
  now = Date.now(),
): Promise<Allowance> {
  const pg = exec ?? (await db());
  const billing = await pg.query<BillingRow>(
    "select * from shop_billing where shop_id = $1",
    [shopId],
  );
  const row = billing.rows[0] ?? null;
  // A voided visit is not a visit. A deleted card keeps its visits in the
  // tombstone table, so deleting a card cannot refund the free allowance.
  const count = await pg.query<{ used: number }>(
    `select (select count(*)::int from stamps
              where shop_id = $1 and voided_ms is null)
          + coalesce((select visits from visit_tombstones where shop_id = $1), 0) as used`,
    [shopId],
  );

  const used = count.rows[0]?.used ?? 0;
  const plan: "free" | "unlimited" = row?.plan === "unlimited" ? "unlimited" : "free";
  const status: BillingStatus = row?.status ?? "none";
  const comped = Boolean(row?.comped);
  const limit = plan === "unlimited" ? null : FREE_VISITS;

  let reason: AllowanceReason = "ok";

  if (plan === "unlimited" && !comped) {
    const end = row?.current_period_end_ms ?? 0;
    const grace = Math.max(row?.grace_until_ms ?? 0, end);
    const live = status === "active" || status === "cancelled" || status === "past_due";
    const missingPeriodEndWhileActive =
      status === "active" && !row?.current_period_end_ms && !row?.grace_until_ms;
    if (!live || (!missingPeriodEndWhileActive && now > grace)) reason = "plan_inactive";
  }

  if (plan === "free" && used >= FREE_VISITS) reason = "allowance_used";

  return {
    plan,
    status,
    comped,
    used,
    limit,
    left: limit === null ? null : Math.max(0, limit - used),
    paused: reason !== "ok",
    reason,
    renewsMs: row?.current_period_end_ms ?? null,
    graceMs: row?.grace_until_ms ?? null,
    cancelAtPeriodEnd: Boolean(row?.cancel_at_period_end),
    customerId: row?.customer_id ?? null,
  };
}

/** The reason the counter gives when a visit or a reward is refused. */
export function pauseMessage(allowance: Allowance): string {
  return allowance.reason === "plan_inactive"
    ? "Your plan is not active. The counter is paused."
    : `Your first ${FREE_VISITS} visits are used. The counter is paused.`;
}

export type Gate = { ok: true; allowance: Allowance } | { ok: false; allowance: Allowance; error: string };

/**
 * The gate for a counter action. Call it inside the visit transaction, after
 * locking the shop row, so two tablets cannot share the last free visit.
 */
export async function visitGate(shopId: string, exec?: Queryable): Promise<Gate> {
  const allowance = await allowanceFor(shopId, exec);
  if (!allowance.paused) return { ok: true, allowance };
  return { ok: false, allowance, error: pauseMessage(allowance) };
}
