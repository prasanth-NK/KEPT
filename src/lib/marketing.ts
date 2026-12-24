import { db } from "./db";
import { optedInCustomerCount } from "./marketing-consent";
import { shopDashboard } from "./dashboard";
import { activeCampaign, progressOf, type CampaignProgress } from "./messages/campaigns";
import type { Shop } from "./shops";

const DAYS = 30;
const RETURN_WINDOW_MS = 7 * 86_400_000;

export type WalletReach = {
  cards: number;
  optedInCards: number;
  walletCards: number;
  walletDevices: number;
};

export type PromotionResult = {
  id: string;
  text: string;
  audience: string;
  sentMs: number;
  sent: number;
  total: number;
  skipped: number;
  offerId: string | null;
  offerTitle: string | null;
  offerUses: number;
  cardsVisited: number;
  visits: number;
};

export type ActiveOfferSummary = {
  id: string;
  title: string;
  uses: number;
  endsMs: number;
};

export type MarketingData = {
  days: number;
  sinceMs: number;
  reach: WalletReach;
  growth: {
    newCards: number;
    visits: number;
    returningCustomers: number;
  };
  promotionMessages: number;
  offerUses: number;
  activeOffer: ActiveOfferSummary | null;
  activePromotion: CampaignProgress | null;
  promotions: PromotionResult[];
};

type ReachRow = {
  cards: number;
  wallet_cards: number;
  wallet_devices: number;
};

type PromotionRow = {
  id: string;
  text: string;
  audience: string;
  sent_ms: number;
  sent: number;
  total: number;
  skipped: number;
  offer_id: string | null;
  offer_title: string | null;
  offer_uses: number;
  cards_visited: number;
  visits: number;
};

type ActiveOfferRow = {
  id: string;
  title: string;
  ends_ms: number;
  uses: number;
};

function count(value: unknown): number {
  return Number(value ?? 0);
}

/**
 * What the shop can measure without guessing: how many cards can receive a
 * background update, what the latest promotions reached, and how many people
 * came back or used the linked offer in the week after the send.
 *
 * A visit after a message is a signal, not proof that the message caused it.
 */
export async function marketingData(shop: Shop, now = Date.now()): Promise<MarketingData> {
  const dashboard = await shopDashboard(shop, DAYS, now);
  const pg = await db();

  const [reachResult, optedInCards, messagesResult, offerUsesResult, activeResult, sending, promotionsResult] =
    await Promise.all([
      pg.query<ReachRow>(
        `select count(distinct c.serial)::int as cards,
                count(distinct r.card_serial)::int as wallet_cards,
                count(distinct r.device_id)::int as wallet_devices
           from cards c
           left join registrations r on r.card_serial = c.serial
          where c.shop_id = $1`,
        [shop.id],
      ),
      optedInCustomerCount(shop.id),
      pg.query<{ n: number }>(
        `select count(distinct serial)::int as n
           from message_sends
          where shop_id = $1 and kind = 'campaign' and sent_ms >= $2`,
        [shop.id, dashboard.sinceMs],
      ),
      pg.query<{ n: number }>(
        `select count(*)::int as n
           from offer_claims c
           join offers o on o.id = c.offer_id
          where o.shop_id = $1 and c.used_ms >= $2`,
        [shop.id, dashboard.sinceMs],
      ),
      pg.query<ActiveOfferRow>(
        `select o.id, o.title, o.ends_ms,
                (select count(*)::int from offer_claims c where c.offer_id = o.id) as uses
           from offers o
          where o.shop_id = $1 and o.starts_ms <= $2 and o.ends_ms > $2
          order by o.ends_ms asc
          limit 1`,
        [shop.id, now],
      ),
      activeCampaign(shop.id, now),
      pg.query<PromotionRow>(
        `select c.id, c.text, c.audience, c.sent_ms, c.sent, c.total, c.skipped,
                o.id as offer_id, o.title as offer_title,
                coalesce((
                  select count(*)::int
                    from offer_claims oc
                   where oc.offer_id = o.id
                     and oc.used_ms >= c.sent_ms
                     and exists (
                       select 1 from message_sends m
                        where m.campaign_id = c.id and m.serial = oc.card_serial
                     )
                ), 0) as offer_uses,
                coalesce((
                  select count(distinct s.card_serial)::int
                    from message_sends m
                    join stamps s on s.card_serial = m.serial
                   where m.campaign_id = c.id
                     and m.shop_id = c.shop_id
                     and s.shop_id = c.shop_id
                     and s.voided_ms is null
                     and s.created_ms >= c.sent_ms
                     and s.created_ms < c.sent_ms + $2
                ), 0) as cards_visited,
                coalesce((
                  select count(distinct s.id)::int
                    from message_sends m
                    join stamps s on s.card_serial = m.serial
                   where m.campaign_id = c.id
                     and m.shop_id = c.shop_id
                     and s.shop_id = c.shop_id
                     and s.voided_ms is null
                     and s.created_ms >= c.sent_ms
                     and s.created_ms < c.sent_ms + $2
                ), 0) as visits
           from campaigns c
           left join offers o on o.campaign_id = c.id
          where c.shop_id = $1 and c.status = 'sent' and c.sent_ms is not null
          order by c.sent_ms desc
          limit 12`,
        [shop.id, RETURN_WINDOW_MS],
      ),
    ]);

  const reachRow = reachResult.rows[0];
  const activeRow = activeResult.rows[0];

  return {
    days: DAYS,
    sinceMs: dashboard.sinceMs,
    reach: {
      cards: count(reachRow?.cards),
      optedInCards,
      walletCards: count(reachRow?.wallet_cards),
      walletDevices: count(reachRow?.wallet_devices),
    },
    growth: {
      newCards: dashboard.newCards,
      visits: dashboard.visits,
      returningCustomers: dashboard.returningCustomers,
    },
    promotionMessages: count(messagesResult.rows[0]?.n),
    offerUses: count(offerUsesResult.rows[0]?.n),
    activeOffer: activeRow
      ? {
          id: activeRow.id,
          title: activeRow.title,
          uses: count(activeRow.uses),
          endsMs: Number(activeRow.ends_ms),
        }
      : null,
    activePromotion: sending ? progressOf(sending) : null,
    promotions: promotionsResult.rows.map((row) => ({
      id: row.id,
      text: row.text,
      audience: row.audience,
      sentMs: Number(row.sent_ms),
      sent: count(row.sent),
      total: count(row.total),
      skipped: count(row.skipped),
      offerId: row.offer_id,
      offerTitle: row.offer_title,
      offerUses: count(row.offer_uses),
      cardsVisited: count(row.cards_visited),
      visits: count(row.visits),
    })),
  };
}
