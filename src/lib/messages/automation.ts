import { db } from "@/lib/db";
import { isCardOptedIn, MARKETING_OPT_IN_SQL } from "@/lib/marketing-consent";
import type { CardRow } from "@/lib/pass/types";
import {
  addSilentBonusStamp,
  claimBirthdayYear,
  claimSecondVisitBooster,
  claimWinback,
} from "@/lib/repo";
import { serverBaseUrl } from "@/lib/request";
import { allShops, getShop, type Shop } from "@/lib/shops";
import { pushCardUpdate } from "@/lib/wallet/push";
import { deliverBonus, deliverMessage } from "./deliver";
import { isQuietHour, shopDate, shopHour } from "./quiet";

export const NEUTRAL_SILENT_BIRTHDAY_NOTE = "Card updated";

export type AutomationResult = {
  birthdays: number;
  winbacks: number;
  secondVisits: number;
  skipped: number;
};

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function supportsBirthdayStamp(cardType: string): boolean {
  return cardType === "stamps" || cardType === "spin" || cardType === "levels";
}

async function sendBirthdays(shop: Shop, now: number): Promise<{ sent: number; skipped: number }> {
  const today = shopDate(now, shop.timezone);
  const pg = await db();
  const includeFeb29 = !isLeapYear(today.year) && today.month === 2 && today.day === 28;
  const res = await pg.query<CardRow>(
    `select * from cards
      where shop_id = $1
        and (
          (birthday_month = $2 and birthday_day = $3)
          or ($5::boolean and birthday_month = 2 and birthday_day = 29)
        )
        and coalesce(birthday_year, 0) <> $4`,
    [shop.id, today.month, today.day, today.year, includeFeb29],
  );

  let sent = 0;
  let skipped = 0;
  const baseUrl = serverBaseUrl();

  for (const card of res.rows) {
    // Claim before sending so concurrent workers or cron ticks cannot send twice.
    if (!(await claimBirthdayYear(card.serial, today.year))) continue;

    const optedIn = await isCardOptedIn(card.serial);

    if (supportsBirthdayStamp(card.card_type)) {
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
          if (result === "sent") sent += 1;
          else skipped += 1;
          continue;
        }
      }

      // Not opted in (or opted out before delivery): award the birthday stamp
      // silently with a neutral note and no marketing alert.
      const stamped = await addSilentBonusStamp(card.serial, NEUTRAL_SILENT_BIRTHDAY_NOTE, now);
      if (stamped) {
        await pushCardUpdate(stamped.serial, baseUrl, { silent: true });
        sent += 1;
      } else {
        skipped += 1;
      }
      continue;
    }

    if (!optedIn) {
      skipped += 1;
      continue;
    }

    const text = `Happy birthday, ${card.content.memberName}. Show your card at ${shop.name} today.`;
    const result = await deliverMessage({
      shop,
      serial: card.serial,
      text,
      kind: "birthday",
      baseUrl,
      now,
    });
    if (result === "sent") sent += 1;
    else skipped += 1;
  }

  return { sent, skipped };
}

async function sendWinbacks(shop: Shop, now: number): Promise<{ sent: number; skipped: number }> {
  const pg = await db();
  const cutoff = now - 30 * 86_400_000;
  const cards = await pg.query<CardRow>(
    `select * from cards
      where shop_id = $1
        and ${MARKETING_OPT_IN_SQL}
        and visits >= 2
        and last_stamp_ms > 0
        and last_winback_ms < $2`,
    [shop.id, cutoff],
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
    // Claim before sending so another worker cannot send a duplicate win-back.
    if (!(await claimWinback(card.serial, now, cutoff))) continue;

    const text = `We miss you at ${shop.name}. Your card is ready when you are.`;
    const result = await deliverMessage({
      shop,
      serial: card.serial,
      text,
      kind: "winback",
      baseUrl,
      now,
    });
    if (result === "sent") sent += 1;
    else skipped += 1;
  }

  return { sent, skipped };
}

/**
 * Second-visit nudge for members who joined 2-10 days ago with at most 1 staff visit.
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
    // Claim before sending so concurrent ticks never message the same card twice.
    if (!(await claimSecondVisitBooster(card.serial, now))) continue;

    const text =
      card.card_type === "stamps"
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
    if (result === "sent") sent += 1;
    else skipped += 1;
  }

  return { sent, skipped };
}

/**
 * Run birthday, win-back and second-visit checks. Scheduled runs respect each
 * shop's quiet hours and leave cards unclaimed until daytime.
 */
export async function runAutomations(
  now = Date.now(),
  shopId?: string,
  options: { respectQuietHours?: boolean } = {},
): Promise<AutomationResult> {
  const respectQuietHours = options.respectQuietHours ?? true;
  const shops = shopId ? [await getShop(shopId)].filter((shop): shop is Shop => shop !== null) : await allShops();
  let birthdays = 0;
  let winbacks = 0;
  let secondVisits = 0;
  let skipped = 0;

  for (const shop of shops) {
    if (respectQuietHours && isQuietHour(shopHour(now, shop.timezone), shop.quiet_start, shop.quiet_end)) {
      continue;
    }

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
