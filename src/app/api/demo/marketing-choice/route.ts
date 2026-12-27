import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { isMarketingOptedIn, optedInCustomerCount } from "@/lib/marketing-consent";
import { recipientCount } from "@/lib/messages/audience";
import { runAutomations } from "@/lib/messages/automation";
import { createCampaign, getCampaign, runCampaign } from "@/lib/messages/campaigns";
import { sendCardUpdate, weeklyMessageCount } from "@/lib/messages/deliver";
import { buildPassJson, NEUTRAL_BACK_MESSAGE } from "@/lib/pass/passjson";
import type { CardState } from "@/lib/pass/types";
import { getCard, setCardMessage } from "@/lib/repo";
import { baseUrlFrom } from "@/lib/request";
import { DEMO_SHOP_SLUG, ensureSeed } from "@/lib/seed";
import { getShop, getShopBySlug, listLocations, syncShopToCards } from "@/lib/shops";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Dev only: inspect consent history and run deterministic marketing/alert checks. */
export async function GET(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "not_available" }, { status: 404 });
  }
  await ensureSeed();
  const url = new URL(request.url);
  const serial = url.searchParams.get("serial") ?? "";
  const shopSlug = url.searchParams.get("shop") ?? DEMO_SHOP_SLUG;
  const pg = await db();

  if (serial) {
    const card = await getCard(serial);
    const events = await pg.query(
      `select id, shop_id, card_serial, opted_in, changed_ms, source, wording_version
         from marketing_consent_events
        where card_serial = $1
        order by changed_ms asc, id asc`,
      [serial],
    );
    const sends = await pg.query(
      `select id, kind, text, sent_ms, campaign_id
         from message_sends
        where serial = $1
        order by sent_ms asc`,
      [serial],
    );
    const invites = await pg.query(
      "select id, token, created_ms, used_ms from review_invites where card_serial = $1",
      [serial],
    );
    const weekly = await weeklyMessageCount(serial, Date.now());
    return Response.json({
      card: card
        ? {
            serial: card.serial,
            shopId: card.shop_id,
            stamps: card.content.stamps,
            note: card.content.note,
            message: card.content.message ?? null,
            optedIn: isMarketingOptedIn(card),
            marketingOptInMs: card.marketing_opt_in_ms ?? null,
            silentUpdate: Boolean(card.silent_update),
            birthdayYear: card.birthday_year,
            lastWinbackMs: card.last_winback_ms,
            lastSecondVisitMs: card.last_second_visit_ms ?? 0,
          }
        : null,
      events: events.rows,
      sends: sends.rows,
      invites: invites.rows,
      weeklyCount: weekly,
    });
  }

  const shop = await getShopBySlug(shopSlug);
  if (!shop) return Response.json({ error: "no_shop" }, { status: 404 });
  const now = Date.now();
  return Response.json({
    shopId: shop.id,
    shopSlug: shop.slug,
    optedIn: await optedInCustomerCount(shop.id),
    audiences: {
      everyone: await recipientCount(shop.id, "everyone", now),
      regulars: await recipientCount(shop.id, "regulars", now),
      near: await recipientCount(shop.id, "near", now),
      lapsed: await recipientCount(shop.id, "lapsed", now),
    },
  });
}

export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "not_available" }, { status: 404 });
  }
  await ensureSeed();
  const baseUrl = baseUrlFrom(request.headers);
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const pg = await db();
  const action = String(body.action ?? "");

  if (action === "set_birthday_today") {
    const serial = String(body.serial ?? "");
    const card = await getCard(serial);
    if (!card || !card.shop_id) return Response.json({ error: "no_card" }, { status: 404 });
    const shop = await getShop(card.shop_id);
    if (!shop) return Response.json({ error: "no_shop" }, { status: 404 });
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: shop.timezone,
      month: "numeric",
      day: "numeric",
    }).formatToParts(new Date());
    const month = Number(parts.find((p) => p.type === "month")?.value ?? 1);
    const day = Number(parts.find((p) => p.type === "day")?.value ?? 1);
    await pg.query(
      "update cards set birthday_month = $2, birthday_day = $3, birthday_year = null where serial = $1",
      [serial, month, day],
    );
    return Response.json({ ok: true, month, day });
  }

  if (action === "fill_weekly_cap") {
    const serial = String(body.serial ?? "");
    const card = await getCard(serial);
    if (!card || !card.shop_id) return Response.json({ error: "no_card" }, { status: 404 });
    const shop = await getShop(card.shop_id);
    if (!shop) return Response.json({ error: "no_shop" }, { status: 404 });
    const now = Date.now();
    for (let i = 0; i < shop.messages_per_week; i += 1) {
      await pg.query(
        `insert into message_sends (id, shop_id, campaign_id, serial, kind, text, sent_ms)
         values ($1, $2, null, $3, 'campaign', 'Cap filler', $4)`,
        [randomUUID(), shop.id, serial, now - (i + 1) * 1000],
      );
    }
    return Response.json({ ok: true, weeklyCount: await weeklyMessageCount(serial, now) });
  }

  if (action === "prep_second_visit") {
    const serial = String(body.serial ?? "");
    const createdMs = Date.now() - 5 * 86_400_000;
    await pg.query(
      "update cards set created_ms = $2, visits = 1, last_second_visit_ms = 0 where serial = $1",
      [serial, createdMs],
    );
    return Response.json({ ok: true });
  }

  if (action === "run_automations") {
    const result = await runAutomations(Date.now(), undefined, { respectQuietHours: false });
    return Response.json({ ok: true, result });
  }

  if (action === "send_cap_none") {
    const serial = String(body.serial ?? "");
    const text = String(body.text ?? "Cap-none test message");
    const card = await getCard(serial);
    if (!card || !card.shop_id) return Response.json({ error: "no_card" }, { status: 404 });
    const shop = await getShop(card.shop_id);
    if (!shop) return Response.json({ error: "no_shop" }, { status: 404 });
    const result = await sendCardUpdate({
      shop,
      serial,
      text,
      kind: "campaign",
      baseUrl,
      now: Date.now(),
      cap: "none",
    });
    return Response.json({ ok: true, result });
  }

  if (action === "queue_and_run_campaign") {
    const shopSlug = String(body.shop ?? DEMO_SHOP_SLUG);
    const shop = await getShopBySlug(shopSlug);
    if (!shop) return Response.json({ error: "no_shop" }, { status: 404 });
    const staff = await pg.query<{ id: string }>("select id from staff where shop_id = $1 limit 1", [shop.id]);
    const now = Date.now();
    const campaign = await createCampaign({
      shop,
      text: String(body.text ?? "Test campaign message"),
      audience: "everyone",
      sendAt: now + 60 * 60_000, // future so caller can opt a member out before forcing
      staffId: staff.rows[0]?.id ?? "demo",
    });
    if (body.seedDeliveries === true) {
      // Simulate the campaign having already queued its recipient list before opt-out
      const serials = Array.isArray(body.serials) ? body.serials.map(String) : [];
      if (serials.length > 0) {
        await pg.query(
          `insert into campaign_deliveries (campaign_id, serial, status, attempts, updated_ms)
           select $1, s.serial, 'pending', 0, $3
             from unnest($2::text[]) as s(serial)
           on conflict (campaign_id, serial) do nothing`,
          [campaign.id, serials, now],
        );
        await pg.query(
          "update campaigns set started_ms = $2, total = $3 where id = $1",
          [campaign.id, now, serials.length],
        );
      }
    }
    return Response.json({ ok: true, campaign: await getCampaign(campaign.id) });
  }

  if (action === "run_campaign_now") {
    const id = String(body.id ?? "");
    const now = Date.now();
    await pg.query(
      "update campaigns set send_at_ms = $2, next_try_ms = null where id = $1 and status = 'scheduled'",
      [id, now - 1000],
    );
    await runCampaign(id);
    const deliveries = await pg.query(
      "select serial, status, attempts, last_error from campaign_deliveries where campaign_id = $1 order by serial",
      [id],
    );
    return Response.json({ ok: true, campaign: await getCampaign(id), deliveries: deliveries.rows });
  }

  if (action === "sync_shop_cards") {
    const shopSlug = String(body.shop ?? DEMO_SHOP_SLUG);
    const shop = await getShopBySlug(shopSlug);
    if (!shop) return Response.json({ error: "no_shop" }, { status: 404 });
    const serials = await syncShopToCards(shop, await listLocations(shop.id));
    return Response.json({ ok: true, count: serials.length });
  }

    if (action === "clear_message") {
    const serial = String(body.serial ?? "");
    const value = typeof body.value === "string" ? body.value : "";
    await setCardMessage(serial, value, Date.now());
    return Response.json({ ok: true });
  }

  if (action === "check_pass_alerts") {
    const kinds = [
      "stamps",
      "coupon",
      "points",
      "spin",
      "levels",
      "prepaid",
      "membership",
      "pack",
    ] as const;
    const baseState: CardState = {
      shopName: "Marlow Coffee",
      shopSlug: "marlow",
      reward: "Free flat white",
      stamps: 3,
      stampsNeeded: 8,
      memberName: "Ana",
      memberCode: "AB1234",
      colors: { background: "#111111", foreground: "#ffffff", accent: "#c8f135" },
      note: "Thanks for coming in",
      points: 30,
      pointsNeeded: 100,
      pointsPerVisit: 10,
      spinPrizes: [{ label: "Free pastry", weight: 1 }],
      levels: [{ name: "Bronze", visits: 0, perk: "Free oat milk" }],
      balanceCents: 1500,
      bonusPercent: 10,
      membershipName: "Daily Coffee",
      visitsLeft: 4,
      visitsPerPeriod: 5,
      period: "week",
      periodEndMs: Date.now() + 7 * 86_400_000,
      packName: "10 Coffees",
      packVisits: 10,
      packValidDays: 90,
      packEndMs: Date.now() + 30 * 86_400_000,
      validUntilMs: Date.now() + 14 * 86_400_000,
    };

    const build = (state: CardState, silent = false) =>
      buildPassJson({
        card: state,
        serial: "test-serial",
        passTypeId: "pass.test",
        teamId: "TEAM123",
        webServiceUrl: "https://example.test/api",
        authenticationToken: "tok",
        supportEmail: "help@example.test",
        silent,
      });

    const allFields = (pass: Record<string, unknown>) => {
      const sc = pass.storeCard as Record<string, Array<Record<string, unknown>>>;
      return [
        ...(sc.headerFields ?? []),
        ...(sc.primaryFields ?? []),
        ...(sc.secondaryFields ?? []),
        ...(sc.auxiliaryFields ?? []),
        ...(sc.backFields ?? []),
      ];
    };

    const results: Record<string, boolean> = {};
    for (const kind of kinds) {
      // 1. No message (existing card on phone): back-message present with neutral text, no changeMessage on back-message
      const pNoMsg = build({ ...baseState, kind, message: undefined, note: "Thanks for coming in" }, false);
      const backNoMsg = (pNoMsg.storeCard as { backFields: Array<Record<string, unknown>> }).backFields.find((f) => f.key === "back-message");
      results[`${kind}:no-msg-neutral`] = Boolean(backNoMsg && backNoMsg.value === NEUTRAL_BACK_MESSAGE && !("changeMessage" in backNoMsg));

      // 2. Real new shop message (and stamp+message together): back-message has changeMessage, ONLY ONE field in entire pass has changeMessage
      const pRealMsg = build({ ...baseState, kind, message: "Weekend pastry special!", note: "Weekend pastry special!" }, false);
      const backReal = (pRealMsg.storeCard as { backFields: Array<Record<string, unknown>> }).backFields.find((f) => f.key === "back-message");
      const alertingReal = allFields(pRealMsg).filter((f) => "changeMessage" in f);
      results[`${kind}:real-msg-single-alert`] = Boolean(
        backReal &&
          backReal.value === "Weekend pastry special!" &&
          typeof backReal.changeMessage === "string" &&
          alertingReal.length === 1 &&
          alertingReal[0].key === "back-message",
      );

      // 3. Clearing a message or setting neutral text: back-message has neutral text and NO changeMessage
      const pCleared = build({ ...baseState, kind, message: "", note: "" }, false);
      const backCleared = (pCleared.storeCard as { backFields: Array<Record<string, unknown>> }).backFields.find((f) => f.key === "back-message");
      const pNeutral = build({ ...baseState, kind, message: NEUTRAL_BACK_MESSAGE, note: NEUTRAL_BACK_MESSAGE }, false);
      const backNeutral = (pNeutral.storeCard as { backFields: Array<Record<string, unknown>> }).backFields.find((f) => f.key === "back-message");
      results[`${kind}:clear-or-neutral-no-alert`] = Boolean(
        backCleared && backCleared.value === NEUTRAL_BACK_MESSAGE && !("changeMessage" in backCleared) &&
        backNeutral && backNeutral.value === NEUTRAL_BACK_MESSAGE && !("changeMessage" in backNeutral),
      );

      // 4. Silent flag: ZERO fields have changeMessage (even when a real message exists)
      const pSilent = build({ ...baseState, kind, message: "Weekend pastry special!", note: "Weekend pastry special!" }, true);
      const alertingSilent = allFields(pSilent).filter((f) => "changeMessage" in f);
      results[`${kind}:silent-zero-alerts`] = alertingSilent.length === 0;
    }

    return Response.json({ ok: Object.values(results).every(Boolean), results });
  }

  return Response.json({ error: "unknown_action" }, { status: 400 });
}
