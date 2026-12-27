import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { nextAllowedTime, zonedTimeToUtc } from "@/lib/messages/quiet";
import { recipientCount } from "@/lib/messages/audience";
import { createCampaign, type CampaignRow } from "@/lib/messages/campaigns";
import type { CardRow } from "@/lib/pass/types";
import { logEvent } from "@/lib/repo";
import { findCardByMemberCode, normaliseMemberCode, type Shop } from "@/lib/shops";

export type OfferRow = {
  id: string;
  shop_id: string;
  title: string;
  details: string;
  starts_ms: number;
  ends_ms: number;
  created_ms: number;
  created_by: string | null;
  campaign_id: string | null;
};

export type OfferView = {
  id: string;
  title: string;
  details: string;
  endsMs: number;
};

export type OfferWithUse = OfferView & { usedMs: number | null };

export type CreateOfferResult = { ok: true; offer: OfferRow } | { ok: false; error: string };
export type UseOfferResult =
  | { ok: true; offer: OfferRow; card: CardRow }
  | { ok: false; error: string };

const DAY_MS = 86_400_000;

export async function activeOffer(shopId: string, now: number): Promise<OfferRow | null> {
  const pg = await db();
  const res = await pg.query<OfferRow>(
    `select * from offers
      where shop_id = $1 and starts_ms <= $2 and ends_ms > $2
      order by ends_ms asc
      limit 1`,
    [shopId, now],
  );
  return res.rows[0] ?? null;
}

export async function offerForCard(shopId: string, serial: string, now: number): Promise<OfferWithUse | null> {
  const offer = await activeOffer(shopId, now);
  if (!offer) return null;
  const pg = await db();
  const claim = await pg.query<{ used_ms: number }>(
    "select used_ms from offer_claims where offer_id = $1 and card_serial = $2",
    [offer.id, serial],
  );
  return {
    id: offer.id,
    title: offer.title,
    details: offer.details,
    endsMs: offer.ends_ms,
    usedMs: claim.rows[0]?.used_ms ?? null,
  };
}

function parseEnd(shop: Shop, endsOn: string, now: number): { ends?: number; error?: string } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(endsOn);
  if (!match) return { error: "Pick an end date." };
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    return { error: "That end date is not real." };
  }

  // The offer runs to the last minute of the chosen day, in shop time.
  const ends = zonedTimeToUtc({ year, month, day, hour: 23, minute: 59 }, shop.timezone) + 59_000;
  if (ends <= now + 60_000) return { error: "The end date must be in the future." };
  if (ends > now + 365 * DAY_MS) return { error: "Keep the offer under one year." };
  return { ends };
}

export async function createOffer(input: {
  shop: Shop;
  title: string;
  details: string;
  endsOn: string;
  staffId: string;
  now: number;
}): Promise<CreateOfferResult> {
  const title = input.title.trim().replace(/\s+/g, " ");
  const details = input.details.trim().replace(/\s+/g, " ");
  if (title.length < 2 || title.length > 60) return { ok: false, error: "Title must be 2 to 60 letters." };
  if (details.length < 2 || details.length > 140) return { ok: false, error: "Details must be 2 to 140 letters." };

  const end = parseEnd(input.shop, input.endsOn, input.now);
  if (end.error || !end.ends) return { ok: false, error: end.error ?? "Pick an end date." };

  const existing = await activeOffer(input.shop.id, input.now);
  if (existing) return { ok: false, error: "An offer is already live. End it first." };

  const pg = await db();
  const offer: OfferRow = {
    id: randomUUID(),
    shop_id: input.shop.id,
    title,
    details,
    starts_ms: input.now,
    ends_ms: end.ends,
    created_ms: input.now,
    created_by: input.staffId,
    campaign_id: null,
  };
  await pg.query(
    `insert into offers (id, shop_id, title, details, starts_ms, ends_ms, created_ms, created_by)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [offer.id, offer.shop_id, offer.title, offer.details, offer.starts_ms, offer.ends_ms, offer.created_ms, offer.created_by],
  );
  await logEvent("offer", `Offer created: ${title}`, undefined);
  return { ok: true, offer };
}

export async function announceOffer(input: {
  shop: Shop;
  offer: OfferRow;
  staffId: string;
  now: number;
}): Promise<CampaignRow> {
  if ((await recipientCount(input.shop.id, "everyone", input.now)) === 0) {
    throw new Error("No card has joined yet, so there is no one to tell.");
  }

  const dateLabel = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: input.shop.timezone,
  }).format(new Date(input.offer.ends_ms));
  const body = `${input.offer.title}. ${input.offer.details} Ends ${dateLabel}.`.slice(0, 140);
  const sendAt = nextAllowedTime(
    input.now,
    input.shop.quiet_start,
    input.shop.quiet_end,
    input.shop.timezone,
  );

  const campaign = await createCampaign({
    shop: input.shop,
    text: body,
    audience: "everyone",
    sendAt,
    staffId: input.staffId,
  });

  // One offer belongs to the campaign that announced it. The link lets the
  // marketing page show uses next to the message that promoted the offer.
  const pg = await db();
  await pg.query("update offers set campaign_id = $2 where id = $1 and campaign_id is null", [
    input.offer.id,
    campaign.id,
  ]);

  return campaign;
}

export async function endOffer(shopId: string, id: string, now: number): Promise<boolean> {
  const pg = await db();
  const res = await pg.query<{ id: string }>(
    `update offers
        set starts_ms = least(starts_ms, $3 - 1),
            ends_ms = $3
      where id = $1 and shop_id = $2 and ends_ms > $3
      returning id`,
    [id, shopId, now],
  );
  return Boolean(res.rows[0]);
}

export async function markOfferUsed(input: {
  shop: Shop;
  memberCode: string;
  staffId: string;
  now: number;
}): Promise<UseOfferResult> {
  const memberCode = normaliseMemberCode(input.memberCode);
  if (memberCode.length < 4) return { ok: false, error: "Enter the member code from the card." };

  const offer = await activeOffer(input.shop.id, input.now);
  if (!offer) return { ok: false, error: "No offer is live right now." };

  const card = await findCardByMemberCode(input.shop.id, memberCode);
  if (!card) return { ok: false, error: `No card ${memberCode} in this shop.` };

  const pg = await db();
  const claim = await pg.query<{ id: string }>(
    `insert into offer_claims (id, offer_id, card_serial, used_ms, used_by)
     values ($1, $2, $3, $4, $5)
     on conflict (offer_id, card_serial) do nothing
     returning id`,
    [randomUUID(), offer.id, card.serial, input.now, input.staffId],
  );
  if (!claim.rows[0]) return { ok: false, error: "This offer was already used for that card." };

  await logEvent("offer", `Offer used by ${card.content.memberName}: ${offer.title}`, card.serial);
  return { ok: true, offer, card };
}

export async function listOffers(shopId: string, limit = 20): Promise<(OfferRow & { used: number })[]> {
  const pg = await db();
  const res = await pg.query<OfferRow & { used: number }>(
    `select o.*,
            (select count(*)::int from offer_claims c where c.offer_id = o.id) as used
       from offers o
      where o.shop_id = $1
      order by o.created_ms desc
      limit $2`,
    [shopId, limit],
  );
  return res.rows;
}
