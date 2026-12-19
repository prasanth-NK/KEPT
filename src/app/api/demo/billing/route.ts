import { allowanceFor } from "@/lib/billing/allowance";
import { devCancel, devExpire, devSubscribe } from "@/lib/billing/dev";
import { saveDodoCustomer } from "@/lib/billing/dodo";
import { db } from "@/lib/db";
import { ensureSeed } from "@/lib/seed";
import { getShopBySlug } from "@/lib/shops";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Dev only: fill a shop's visit log and move it through a plan, so the billing
 * check can reach the free limit and pay, cancel and expire with no network.
 * It never touches the demo shops unless the check names one.
 */
export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "not_available" }, { status: 404 });
  }

  let body: { shop?: unknown; action?: unknown; count?: unknown; period?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  await ensureSeed();

  const shop = await getShopBySlug(String(body.shop ?? ""));
  if (!shop) return Response.json({ error: "no_shop" }, { status: 404 });

  const action = String(body.action ?? "");

  if (action === "seed_visits") {
    const raw = Math.trunc(Number(body.count ?? 0));
    const count = Number.isFinite(raw) ? Math.max(0, Math.min(1000, raw)) : 0;
    if (count === 0) return Response.json({ error: "count_required" }, { status: 422 });

    const pg = await db();
    const card = await pg.query<{ serial: string }>(
      `select serial from cards
        where shop_id = $1
        order by coalesce(created_ms, updated_ms) desc
        limit 1`,
      [shop.id],
    );
    const serial = card.rows[0]?.serial ?? `seed-${shop.id}`;
    const now = Date.now();
    const token = `${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

    await pg.query(
      `insert into stamps (id, shop_id, card_serial, staff_id, step, code, created_ms)
       select 'seed-' || $3 || '-' || i, $1, $2, null, 0, '000000', $4::double precision - (i * 60000)
         from generate_series(1, $5::int) as i`,
      [shop.id, serial, token, now, count],
    );
  } else if (action === "subscribe") {
    await devSubscribe(shop.id, body.period === "year" ? "year" : "month");
  } else if (action === "cancel") {
    await devCancel(shop.id);
  } else if (action === "expire") {
    await devExpire(shop.id);
  } else if (action === "link_customer") {
    // Test stand-in for the customer Dodo makes before its checkout.
    await saveDodoCustomer(shop.id, `dev_cus_${shop.id}`);
  } else {
    return Response.json({ error: "unknown_action" }, { status: 400 });
  }

  const allowance = await allowanceFor(shop.id);

  return Response.json({
    ok: true,
    slug: shop.slug,
    action,
    plan: allowance.plan,
    status: allowance.status,
    used: allowance.used,
    paused: allowance.paused,
    comped: allowance.comped,
    cancelAtPeriodEnd: allowance.cancelAtPeriodEnd,
    periodEndMs: allowance.renewsMs,
    customerId: allowance.customerId,
  });
}
