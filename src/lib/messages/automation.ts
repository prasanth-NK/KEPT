import { db } from "@/lib/db";
import { isCardOptedIn, MARKETING_OPT_IN_SQL } from "@/lib/marketing-consent";
import type { CardRow } from "@/lib/pass/types";
import {
  addSilentBonusStamp,
  markBirthdayYear,
  markSecondVisitBooster,
  markWinback,
} from "@/lib/repo";
import { serverBaseUrl } from "@/lib/request";
import { allShops, getShop, type Shop } from "@/lib/shops";
import { pushCardUpdate } from "@/lib/wallet/push";
import { deliverBonus, deliverMessage } from "./deliver";
import { shopDate } from "./quiet";

export const NEUTRAL_SILENT_BIRTHDAY_NOTE = "Card updated";

export type AutomationResult = {
  birthdays: number;
  winbacks: number;
  secondVisits: number;
  skipped: number;
};

async function sendBirthdays(shop: Shop, now: number): Promise<{ sent: number; skipped: number }> {
  const today = shopDate(now, shop.timezone);
  const pg = await db();
  const res = await pg.query<CardRow>(
    `select * from cards
      where shop_id = $1
        and birthday_month = $2
        and birthday_day = $3
        and coalesce(birthday_year, 0) <> $4`,
    [shop.id, today.month, today.day, today.year],
  );

  let sent = 0;
  let skipped = 0;
  const baseUrl = serverBaseUrl();

  for (const card of res.rows) {
    const optedIn = await isCardOptedIn(card.serial);
    if (optedIn) {
      const text = `Happy birthday, ${card.content.memberName}. One stamp is on us.`;
      const result = await deliverBonus({
        shop,
        serial: card.serial,
        text,
        kind: "birthday",
        baseUrl,
        now,
      });
      if (result !== "opted_out") {
        // Mark the year even when the weekly cap stops the message. No retry loop.
        await markBirthdayYear(card.serial, today.year);
        if (result === "sent") sent += 1;
        else skipped += 1;
        continue;
      }
    }

    // Not opted in (the usual case): award the birthday stamp silently with a
    // neutral note, no birthday message, no alert, once a year, bypassing and
    // not counting toward the weekly message cap.
    const stamped = await addSilentBonusStamp(card.serial, NEUTRAL_SILENT_BIRTHDAY_NOTE, now);
    await markBirthdayYear(card.serial, today.year);
    if (stamped) {
      await pushCardUpdate(stamped.serial, baseUrl, { silent: true });
      sent += 1;
    } else {
      skipped += 1;
    }
  }

  return { sent, skipped };
}

async function sendWinbacks(shop: Shop, now: number): Promise<{ sent: number; skipped: number }> {
  const pg = await db();
  const cards = await pg.query<CardRow>(
    `select * from cards
      where shop_id = $1
        and ${MARKETING_OPT_IN_SQL}
        and visits >= 2
        and last_stamp_ms > 0
        and last_winback_ms < $2`,
    [shop.id, now - 30 * 86_400_000],
  );
  if (cards.rows.length === 0) return { sent: 0, skipped: 0 };

  const history = await pg.query<{ card_serial: string; created_ms: number }>(
    `select card_serial, created_ms from stamps
      where shop_id = $1 and created_ms > $2
      order by created_ms asc`,
    [shop.id, now - 180 * 86_400_000],
  );

  const visits = new Map<string, number[]>();
  for (const row of history.rows) {
    const list = visits.get(row.card_serial) ?? [];
    list.push(row.created_ms);
    visits.set(row.card_serial, list);
  }

  let sent = 0;
  let skipped = 0;
  const baseUrl = serverBaseUrl();

  for (const card of cards.rows) {
    const times = visits.get(card.serial) ?? [card.last_stamp_ms];
    let threshold = 14 * 86_400_000;

    // Two visit times give a real gap. A card with one recorded stamp still
    // gets the 14-day floor, so a quiet regular is not missed.
    if (times.length >= 2) {
      const visitGaps: number[] = [];
      for (let i = 1; i < times.length; i += 1) {
        const gap = times[i] - times[i - 1];
        if (gap > 0) visitGaps.push(gap);
      }
      if (visitGaps.length > 0) {
        const recent = visitGaps.slice(-5);
        const average = recent.reduce((sum, gap) => sum + gap, 0) / recent.length;
        threshold = Math.max(average * 1.8, 14 * 86_400_000);
      }
    }

    if (now - card.last_stamp_ms <= threshold) continue;

    const text = `We miss you at ${shop.name}. Your card is ready when you are.`;
    const result = await deliverMessage({
      shop,
      serial: card.serial,
      text,
      kind: "winback",
      baseUrl,
      now,
    });
    if (result === "opted_out") {
      skipped += 1;
      continue;
    }
    await markWinback(card.serial, now);
    if (result === "sent") sent += 1;
    else skipped += 1;
  }

  return { sent, skipped };
}

/**
 * Massive Rocket "Second Purchase" loop: nudge members who joined 2–10 days ago
 * with at most 1 staff visit so they convert into repeat regulars.
 */
async function sendSecondVisitBoosters(
  shop: Shop,
  now: number,
): Promise<{ sent: number; skipped: number }> {
  if (shop.card_type === "coupon") return { sent: 0, skipped: 0 };

  const pg = await db();
  const minCreated = now - 10 * 86_400_000;
  const maxCreated = now - 2 * 86_400_000;
  const cards = await pg.query<CardRow>(
    `select * from cards
      where shop_id = $1
        and ${MARKETING_OPT_IN_SQL}
        and card_type <> 'coupon'
        and visits <= 1
        and last_second_visit_ms = 0
        and coalesce(created_ms, updated_ms) between $2 and $3`,
    [shop.id, minCreated, maxCreated],
  );
  if (cards.rows.length === 0) return { sent: 0, skipped: 0 };

  let sent = 0;
  let skipped = 0;
  const baseUrl = serverBaseUrl();

  for (const card of cards.rows) {
    const text =
      shop.card_type === "stamps"
        ? `Come back to ${shop.name} this week — your card is one scan closer to ${shop.reward}.`
        : `Ready for your next visit at ${shop.name}? Open your card in Wallet when you drop by.`;
    const result = await deliverMessage({
      shop,
      serial: card.serial,
      text,
      kind: "second_visit",
      baseUrl,
      now,
    });
    if (result === "opted_out") {
      skipped += 1;
      continue;
    }
    await markSecondVisitBooster(card.serial, now);
    if (result === "sent") sent += 1;
    else skipped += 1;
  }

  return { sent, skipped };
}

/**
 * Run the birthday, win-back and second-visit checks. With no shop, every shop
 * is checked; the background timer uses that. With a shop id, only that shop
 * is checked and the counts are for that shop alone.
 */
export async function runAutomations(now = Date.now(), shopId?: string): Promise<AutomationResult> {
  const shops = shopId ? [await getShop(shopId)].filter((shop): shop is Shop => shop !== null) : await allShops();
  let birthdays = 0;
  let winbacks = 0;
  let secondVisits = 0;
  let skipped = 0;

  for (const shop of shops) {
    if (shop.birthday_bonus) {
      const result = await sendBirthdays(shop, now);
      birthdays += result.sent;
      skipped += result.skipped;
    }
    if (shop.winback) {
      const result = await sendWinbacks(shop, now);
      winbacks += result.sent;
      skipped += result.skipped;
    }
    if (shop.second_visit_booster) {
      const result = await sendSecondVisitBoosters(shop, now);
      secondVisits += result.sent;
      skipped += result.skipped;
    }
  }

  return { birthdays, winbacks, secondVisits, skipped };
}
