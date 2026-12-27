import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { isCardOptedIn, requiresMarketingConsent } from "@/lib/marketing-consent";
import { addBonusStamps, setCardMessage } from "@/lib/repo";
import type { Shop } from "@/lib/shops";
import { pushCardUpdate } from "@/lib/wallet/push";

export type DeliveryKind = "campaign" | "birthday" | "winback" | "second_visit" | "review";
export type DeliveryResult = "sent" | "capped" | "opted_out" | "failed";

/** How many messages this card got in the last seven days. */
export async function weeklyMessageCount(serial: string, now: number): Promise<number> {
  const pg = await db();
  const res = await pg.query<{ count: number }>(
    `select count(*)::int as count from message_sends
      where serial = $1 and sent_ms > $2
        and kind in ('campaign', 'birthday', 'winback', 'second_visit')`,
    [serial, now - 7 * 86_400_000],
  );
  return Number(res.rows[0]?.count ?? 0);
}

export async function recordMessage(input: {
  shopId: string;
  serial: string;
  campaignId?: string | null;
  kind: DeliveryKind;
  text: string;
  now: number;
}): Promise<boolean> {
  const pg = await db();
  const res = await pg.query<{ id: string }>(
    `insert into message_sends (id, shop_id, campaign_id, serial, kind, text, sent_ms)
     select $1, $2, $3, $4, $5, $6, $7
      where exists (select 1 from cards where serial = $4)
     on conflict do nothing
     returning id`,
    [randomUUID(), input.shopId, input.campaignId ?? null, input.serial, input.kind, input.text, input.now],
  );
  return res.rows.length > 0;
}

/** One sender: fresh consent check, cap, card write, render, push and history. */
export async function sendCardUpdate(input: {
  shop: Shop;
  serial: string;
  text: string;
  kind: DeliveryKind;
  campaignId?: string | null;
  baseUrl: string;
  now: number;
  bonus?: number;
  cap?: "marketing" | "none";
}): Promise<DeliveryResult> {
  // Always check marketing consent on fresh data at send time, even when cap is "none".
  if (requiresMarketingConsent(input.kind)) {
    const optedIn = await isCardOptedIn(input.serial);
    if (!optedIn) return "opted_out";
  }

  if (input.cap !== "none") {
    const used = await weeklyMessageCount(input.serial, input.now);
    if (used >= input.shop.messages_per_week) return "capped";
  }

  const card = input.bonus
    ? await addBonusStamps(input.serial, input.bonus, input.text, input.now)
    : await setCardMessage(input.serial, input.text, input.now);
  if (!card) return "failed";

  // Write the history row before the push. If the process stops here, the
  // worker sees the row and does not write the same message twice. A push is a
  // hint to fetch the card, so a missed wake is safe.
  const recorded = await recordMessage({ ...input, shopId: input.shop.id });
  if (!recorded) return "sent";

  await pushCardUpdate(card.serial, input.baseUrl, { silent: false });
  return "sent";
}

/** A plain message. It goes on the back of the card and changes the pass. */
export async function deliverMessage(input: {
  shop: Shop;
  serial: string;
  text: string;
  kind: DeliveryKind;
  campaignId?: string | null;
  baseUrl: string;
  now: number;
}): Promise<DeliveryResult> {
  return sendCardUpdate({ ...input, cap: "marketing" });
}

/** A message that also adds a stamp, such as a birthday gift. */
export async function deliverBonus(input: {
  shop: Shop;
  serial: string;
  text: string;
  kind: DeliveryKind;
  baseUrl: string;
  now: number;
}): Promise<DeliveryResult> {
  const used = await weeklyMessageCount(input.serial, input.now);
  if (used >= input.shop.messages_per_week) {
    // Still grant the birthday stamp silently so a busy promotion week never costs the birthday gift.
    await addBonusStamps(input.serial, 1, input.text, input.now);
    return "capped";
  }
  return sendCardUpdate({ ...input, bonus: 1, cap: "none" });
}
