import { db } from "./db";
import { shopDate, zonedTimeToUtc } from "./messages/quiet";
import type { Shop } from "./shops";

export const DASHBOARD_RANGES = [7, 30, 90] as const;

export const SOURCE_ORDER = ["poster", "tent", "story", "nfc", "friend", "link", "direct"] as const;
export type SourceKey = (typeof SOURCE_ORDER)[number];

export const SOURCE_LABELS: Record<SourceKey, string> = {
  poster: "Poster QR",
  tent: "Table tent",
  story: "Instagram story",
  nfc: "NFC tap stand",
  friend: "Friend link",
  link: "Shared link",
  direct: "Direct",
};

export type DayBar = { key: string; label: string; visits: number };

export type SmartPrompt = {
  id: string;
  eyebrow: string;
  title: string;
  detail: string;
  audience: "near" | "lapsed" | "everyone";
  messageText: string;
  recipients: number;
};

export type DashboardData = {
  days: number;
  sinceMs: number;
  nowMs: number;
  newCards: number;
  totalCards: number;
  visits: number;
  activeCards: number;
  returningCustomers: number;
  rewards: number;
  avgVisitCents: number;
  estimatedRevenueCents: number;
  funnel: {
    joined: number;
    secondVisit: number;
    regular: number;
    rewarded: number;
  };
  smartPrompts: SmartPrompt[];
  branches: { id: string; name: string; visits: number }[];
  sources: { key: SourceKey; label: string; count: number }[];
  buckets: DayBar[];
  recentJoins: { name: string; code: string; source: string; sourceLabel: string; createdMs: number }[];
  recentRewards: { name: string; code: string; reward: string; redeemedMs: number }[];
};

type LocalDate = { year: number; month: number; day: number };

function addDays(date: LocalDate, days: number): LocalDate {
  const next = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() };
}

function dayKey(date: LocalDate): string {
  return `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
}

function startOfDay(date: LocalDate, timeZone: string): number {
  return zonedTimeToUtc({ ...date, hour: 0, minute: 0 }, timeZone);
}

function labelFor(date: LocalDate): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(date.year, date.month - 1, date.day)));
}

function n(value: unknown): number {
  return Number(value ?? 0);
}

function sourceLabel(source: string): string {
  return SOURCE_LABELS[source as SourceKey] ?? "Other";
}

/** The shop at a glance, for the last `days` shop-local days. */
export async function shopDashboard(shop: Shop, requestedDays: number, now = Date.now()): Promise<DashboardData> {
  const days = (DASHBOARD_RANGES as readonly number[]).includes(requestedDays) ? requestedDays : 30;
  const today = shopDate(now, shop.timezone);
  const since = startOfDay(addDays(today, -(days - 1)), shop.timezone);
  const until = startOfDay(addDays(today, 1), shop.timezone);

  const pg = await db();
  const lapsedCutoff = now - 30 * 86_400_000;

  // Batch 1 (5 queries, matching the 5-connection pool limit).
  const [cardSummary, stampSummary, rewards, activeCards, returningCustomers] = await Promise.all([
    pg.query<{
      new_cards: number;
      total_cards: number;
      second_visit: number;
      regular: number;
      near_count: number;
      lapsed_count: number;
    }>(
      `select count(*) filter (where coalesce(created_ms, updated_ms) >= $2 and coalesce(created_ms, updated_ms) < $3)::int as new_cards,
              count(*)::int as total_cards,
              count(*) filter (where visits >= 2)::int as second_visit,
              count(*) filter (where visits >= 4)::int as regular,
              count(*) filter (
                where coalesce(card_type, 'stamps') in ('stamps', 'spin')
                  and (content->>'stampsNeeded')::int > 0
                  and (content->>'stamps')::int >= 0
                  and (content->>'stamps')::int < (content->>'stampsNeeded')::int
                  and ((content->>'stampsNeeded')::int - (content->>'stamps')::int) <= 2
              )::int as near_count,
              count(*) filter (
                where coalesce(nullif(last_stamp_ms, 0), created_ms, updated_ms) < $4
              )::int as lapsed_count
         from cards
        where shop_id = $1`,
      [shop.id, since, until, lapsedCutoff],
    ),
    pg.query<{ visits: number }>(
      "select count(*)::int as visits from stamps where shop_id = $1 and voided_ms is null and created_ms >= $2 and created_ms < $3",
      [shop.id, since, until],
    ),
    pg.query<{ n: number }>(
      "select count(*)::int as n from redemptions where shop_id = $1 and redeemed_ms >= $2 and redeemed_ms < $3",
      [shop.id, since, until],
    ),
    pg.query<{ n: number }>(
      `select count(distinct card_serial)::int as n from stamps
        where shop_id = $1 and voided_ms is null and created_ms >= $2 and created_ms < $3`,
      [shop.id, since, until],
    ),
    pg.query<{ n: number }>(
      `select count(*)::int as n from (
         select card_serial, created_ms,
                row_number() over (partition by card_serial order by created_ms asc) as step
           from stamps
          where shop_id = $1 and voided_ms is null and created_ms < $2
       ) t
       where t.step = 4 and t.created_ms >= $3`,
      [shop.id, until, since],
    ),
  ]);

  // Batch 2 (5 queries, plus 1 lightweight distinct count).
  const [sourceRows, joinRows, rewardRows, visitRows, branchRows, rewardedCardsRow] = await Promise.all([
    pg.query<{ source: string; n: number }>(
      `select coalesce(join_source, 'direct') as source, count(*)::int as n
         from cards
        where shop_id = $1 and coalesce(created_ms, updated_ms) >= $2 and coalesce(created_ms, updated_ms) < $3
        group by 1`,
      [shop.id, since, until],
    ),
    pg.query<{ name: string; code: string; source: string; created_ms: number }>(
      `select coalesce(content->>'memberName', 'Member') as name,
              coalesce(member_code, '') as code,
              coalesce(join_source, 'direct') as source,
              coalesce(created_ms, updated_ms) as created_ms
         from cards
        where shop_id = $1 and coalesce(created_ms, updated_ms) >= $2 and coalesce(created_ms, updated_ms) < $3
        order by coalesce(created_ms, updated_ms) desc
        limit 5`,
      [shop.id, since, until],
    ),
    pg.query<{ name: string; code: string; reward: string; redeemed_ms: number }>(
      `select coalesce(c.content->>'memberName', 'Member') as name,
              coalesce(c.member_code, '') as code,
              r.reward,
              r.redeemed_ms
         from redemptions r
         join cards c on c.serial = r.card_serial
        where r.shop_id = $1 and r.redeemed_ms >= $2
        order by r.redeemed_ms desc
        limit 5`,
      [shop.id, since],
    ),
    pg.query<{ created_ms: number }>(
      "select created_ms from stamps where shop_id = $1 and voided_ms is null and created_ms >= $2 and created_ms < $3",
      [shop.id, since, until],
    ),
    pg.query<{ id: string; name: string; visits: number }>(
      `select l.id,
              l.name,
              count(s.id)::int as visits
         from locations l
         left join stamps s
           on s.location_id = l.id
          and s.shop_id = $1
          and s.voided_ms is null
          and s.created_ms >= $2
          and s.created_ms < $3
        where l.shop_id = $1
        group by l.id, l.name, l.created_ms
        order by l.created_ms asc`,
      [shop.id, since, until],
    ),
    pg.query<{ n: number }>(
      "select count(distinct card_serial)::int as n from redemptions where shop_id = $1",
      [shop.id],
    ),
  ]);

  const summary = cardSummary.rows[0];
  const newCards = { rows: [{ n: summary?.new_cards ?? 0 }] };
  const totalCards = { rows: [{ n: summary?.total_cards ?? 0 }] };
  const visits = { rows: [{ n: stampSummary.rows[0]?.visits ?? 0 }] };
  const funnelRow = {
    rows: [
      {
        joined: summary?.total_cards ?? 0,
        second_visit: summary?.second_visit ?? 0,
        regular: summary?.regular ?? 0,
        rewarded_cards: rewardedCardsRow.rows[0]?.n ?? 0,
      },
    ],
  };
  const nearCountRow = { rows: [{ n: summary?.near_count ?? 0 }] };
  const lapsedCountRow = { rows: [{ n: summary?.lapsed_count ?? 0 }] };

  const buckets: DayBar[] = Array.from({ length: days }, (_, index) => {
    const date = addDays(today, -(days - 1 - index));
    return { key: dayKey(date), label: labelFor(date), visits: 0 };
  });
  const bucketIndex = new Map(buckets.map((bucket, index) => [bucket.key, index]));
  for (const row of visitRows.rows) {
    const date = shopDate(n(row.created_ms), shop.timezone);
    const index = bucketIndex.get(dayKey(date));
    if (index !== undefined) buckets[index].visits += 1;
  }

  const sourceCounts = new Map(sourceRows.rows.map((row) => [row.source, n(row.n)]));
  const sources = SOURCE_ORDER.map((key) => ({
    key,
    label: SOURCE_LABELS[key],
    count: sourceCounts.get(key) ?? 0,
  }));

  const totalVisits = n(visits.rows[0]?.n);
  const avgVisitCents = Math.max(0, Number(shop.avg_visit_cents ?? 0));
  const estimatedRevenueCents = totalVisits * avgVisitCents;
  const funnelStats = funnelRow.rows[0];
  const nearCount = n(nearCountRow.rows[0]?.n);
  const lapsedCount = n(lapsedCountRow.rows[0]?.n);

  const smartPrompts: SmartPrompt[] = [];
  if (nearCount > 0) {
    smartPrompts.push({
      id: "near-reward",
      eyebrow: "High intent",
      title: `${nearCount} ${nearCount === 1 ? "customer is" : "customers are"} 1–2 stamps away from ${shop.reward}.`,
      detail: "Send a lock-screen nudge to turn almost-full cards into visits this week.",
      audience: "near",
      messageText: `You are so close to ${shop.reward} at ${shop.name}. Drop by this week!`,
      recipients: nearCount,
    });
  }
  if (lapsedCount > 0) {
    smartPrompts.push({
      id: "lapsed-winback",
      eyebrow: "Win back",
      title: `${lapsedCount} ${lapsedCount === 1 ? "regular hasn't" : "regulars haven't"} visited in 30+ days.`,
      detail: "Invite quiet regulars back before they churn permanently.",
      audience: "lapsed",
      messageText: `We miss you at ${shop.name}! Show your card on your next visit.`,
      recipients: lapsedCount,
    });
  }
  if (smartPrompts.length === 0 && n(totalCards.rows[0]?.n) > 0) {
    const count = n(totalCards.rows[0]?.n);
    smartPrompts.push({
      id: "all-regulars",
      eyebrow: "Broadcast ready",
      title: `Share a weekend update with all ${count} ${count === 1 ? "cardholder" : "cardholders"}.`,
      detail: "Quick Wallet lock-screen note — zero email lists or SMS fees.",
      audience: "everyone",
      messageText: `Fresh picks are ready at ${shop.name} this week. Show your card at the counter!`,
      recipients: count,
    });
  }

  return {
    days,
    sinceMs: since,
    nowMs: now,
    newCards: n(newCards.rows[0]?.n),
    totalCards: n(totalCards.rows[0]?.n),
    visits: totalVisits,
    activeCards: n(activeCards.rows[0]?.n),
    returningCustomers: n(returningCustomers.rows[0]?.n),
    rewards: n(rewards.rows[0]?.n),
    avgVisitCents,
    estimatedRevenueCents,
    funnel: {
      joined: n(funnelStats?.joined),
      secondVisit: n(funnelStats?.second_visit),
      regular: n(funnelStats?.regular),
      rewarded: n(funnelStats?.rewarded_cards),
    },
    smartPrompts,
    branches: branchRows.rows.map((b) => ({ id: b.id, name: b.name, visits: n(b.visits) })),
    sources,
    buckets,
    recentJoins: joinRows.rows.map((row) => ({
      name: row.name,
      code: row.code,
      source: row.source,
      sourceLabel: sourceLabel(row.source),
      createdMs: n(row.created_ms),
    })),
    recentRewards: rewardRows.rows.map((row) => ({
      name: row.name,
      code: row.code,
      reward: row.reward,
      redeemedMs: n(row.redeemed_ms),
    })),
  };
}
