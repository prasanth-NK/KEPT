import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { newCodeSecret, newCodeToken } from "./code";
import { db, type Queryable } from "./db";
import type { CardColors, CardLocation, CardRow, CardState } from "./pass/types";

export const DEMO_SERIAL = "marlow-demo";

function token() {
  // Wallet requires at least 16 characters. 24 bytes is plenty.
  return randomBytes(24).toString("hex");
}

export function newAuthToken() {
  return token();
}

type DemoShop = {
  id: string;
  name: string;
  slug: string;
  reward: string;
  stamps_needed: number;
  colors: CardColors;
};

export async function getCard(serial: string): Promise<CardRow | null> {
  const pg = await db();
  const res = await pg.query<CardRow>("select * from cards where serial = $1", [serial]);
  return res.rows[0] ?? null;
}

export async function ensureDemoCard(shop: DemoShop, locations: CardLocation[]): Promise<CardRow> {
  const existing = await getCard(DEMO_SERIAL);
  if (existing) return existing;

  const content: CardState = {
    shopName: shop.name,
    shopSlug: shop.slug,
    reward: shop.reward,
    stamps: 3,
    stampsNeeded: shop.stamps_needed,
    memberName: "Ana R.",
    memberCode: "K4M8TA",
    colors: shop.colors,
    locations,
    note: "Thanks for coming in",
  };

  const pg = await db();
  const now = Date.now();
  await pg.query(
    `insert into cards (serial, pass_type, version, auth_token, content, updated_ms, shop_id, member_code, code_secret, code_token)
     values ($1, $2, 1, $3, $4::jsonb, $5, $6, $7, $8, $9)
     on conflict (serial) do nothing`,
    [DEMO_SERIAL, "storeCard", newAuthToken(), JSON.stringify(content), now, shop.id, "K4M8TA", newCodeSecret(), newCodeToken()],
  );

  const created = await getCard(DEMO_SERIAL);
  if (!created) throw new Error("Could not create the demo card");
  return created;
}

export async function addStamp(serial: string): Promise<CardRow | null> {
  const pg = await db();
  const now = Date.now();
  const res = await pg.query<CardRow>(
    `update cards
        set content = jsonb_set(
              content,
              '{stamps}',
              to_jsonb(greatest((content->>'stamps')::int, least((content->>'stamps')::int + 1, (content->>'stampsNeeded')::int)))
            ),
            version = version + 1,
            updated_ms = $2,
            silent_update = false
      where serial = $1
      returning *`,
    [serial, now],
  );
  await pg.query("delete from rendered where serial = $1", [serial]);
  return res.rows[0] ?? null;
}

/** Dev reset: stamps, visits and the visible message all go back to the start. */
export async function resetDemoCard(serial: string, stamps: number, note: string): Promise<CardRow | null> {
  const pg = await db();
  const now = Date.now();
  const res = await pg.query<CardRow>(
    `update cards
        set content = (content - 'message' - 'note')
              || jsonb_build_object('stamps', $2::int, 'note', $3::text),
            version = version + 1,
            visits = 0,
            last_step = 0,
            last_stamp_ms = 0,
            updated_ms = $4,
            silent_update = false
      where serial = $1
      returning *`,
    [serial, stamps, note, now],
  );
  if (!res.rows[0]) return null;
  await pg.query("delete from rendered where serial = $1", [serial]);
  return res.rows[0];
}

export async function setStamps(serial: string, stamps: number): Promise<CardRow | null> {
  const pg = await db();
  const now = Date.now();
  const res = await pg.query<CardRow>(
    `update cards
        set content = jsonb_set(content, '{stamps}', to_jsonb($2::int)),
            version = version + 1,
            updated_ms = $3,
            silent_update = false
      where serial = $1
      returning *`,
    [serial, stamps, now],
  );
  await pg.query("delete from rendered where serial = $1", [serial]);
  return res.rows[0] ?? null;
}

/**
 * One atomic update for the counter. The two guards in WHERE stop a double
 * tap and a replayed code, even when two requests arrive together.
 */
export async function stampCard(
  serial: string,
  step: number,
  now: number,
  cooldownMs: number,
  note: string,
  exec?: Queryable,
): Promise<CardRow | null> {
  const pg = exec ?? (await db());
  const res = await pg.query<CardRow>(
    `update cards
        set content = jsonb_set(
              jsonb_set(
                content,
                '{stamps}',
                to_jsonb(greatest((content->>'stamps')::int, least((content->>'stamps')::int + 1, (content->>'stampsNeeded')::int)))
              ),
              '{note}',
              to_jsonb($5::text)
            ),
            version = version + 1,
            visits = visits + 1,
            last_step = $2,
            last_stamp_ms = $3,
            updated_ms = $3,
            silent_update = false
      where serial = $1
        and last_step < $2
        and last_stamp_ms <= ($3::double precision - $4::double precision)
      returning *`,
    [serial, step, now, cooldownMs, note],
  );
  if (!res.rows[0]) return null;
  await pg.query("delete from rendered where serial = $1", [serial]);
  return res.rows[0];
}

/**
 * Add points for one staff visit. It is atomic, so a double tap adds points
 * once, and the three-hour visit window holds. Points may pass the reward target;
 * the card keeps them for the next reward.
 */
export async function addPointsCard(
  serial: string,
  points: number,
  step: number,
  now: number,
  cooldownMs: number,
  note: string,
  exec?: Queryable,
): Promise<CardRow | null> {
  const pg = exec ?? (await db());
  const res = await pg.query<CardRow>(
    `update cards
        set content = jsonb_set(
              jsonb_set(
                content,
                '{points}',
                to_jsonb(greatest(0, coalesce((content->>'points')::int, 0) + $5::int))
              ),
              '{note}',
              to_jsonb($6::text)
            ),
            version = version + 1,
            visits = visits + 1,
            last_step = $2,
            last_stamp_ms = $3,
            updated_ms = $3,
            silent_update = false
      where serial = $1
        and card_type = 'points'
        and last_step < $2
        and last_stamp_ms <= ($3::double precision - $4::double precision)
      returning *`,
    [serial, step, now, cooldownMs, points, note],
  );
  if (!res.rows[0]) return null;
  await pg.query("delete from rendered where serial = $1", [serial]);
  return res.rows[0];
}

/** Take one reward's points off the card and keep the rest. */
export async function redeemPointsCard(
  serial: string,
  now: number,
  exec?: Queryable,
): Promise<CardRow | null> {
  const pg = exec ?? (await db());
  const res = await pg.query<CardRow>(
    `update cards
        set content = jsonb_set(
              content,
              '{points}',
              to_jsonb(greatest(0, (content->>'points')::int - (content->>'pointsNeeded')::int))
            ),
            version = version + 1,
            updated_ms = $2,
            silent_update = false
      where serial = $1
        and card_type = 'points'
        and (content->>'points')::int >= (content->>'pointsNeeded')::int
      returning *`,
    [serial, now],
  );
  if (!res.rows[0]) return null;
  await pg.query("delete from rendered where serial = $1", [serial]);
  return res.rows[0];
}

/**
 * Add gift stamps. It does not count as a visit. The queryable is either the
 * pool or a transaction, so a referral payout can add two cards at once.
 */
export type BonusStampOptions = {
  /** Whether to write the note into content.message (default true). */
  setMessage?: boolean;
  /** Whether to mark the pass update silent (default false). */
  silent?: boolean;
};

export async function addBonusStampsWith(
  q: Queryable,
  serial: string,
  count: number,
  note: string,
  now: number,
  options: BonusStampOptions = {},
): Promise<CardRow | null> {
  const stamps = Math.max(0, Math.floor(count));
  if (stamps === 0) {
    const found = await q.query<CardRow>("select * from cards where serial = $1", [serial]);
    return found.rows[0] ?? null;
  }

  const setMessage = options.setMessage !== false;
  const silent = Boolean(options.silent);
  const contentSql = setMessage
    ? `jsonb_set(
              jsonb_set(
                jsonb_set(
                  content,
                  '{stamps}',
                  to_jsonb(greatest((content->>'stamps')::int, least((content->>'stamps')::int + $2::int, (content->>'stampsNeeded')::int)))
                ),
                '{note}',
                to_jsonb($3::text)
              ),
              '{message}',
              to_jsonb($3::text)
            )`
    : `jsonb_set(
              jsonb_set(
                content,
                '{stamps}',
                to_jsonb(greatest((content->>'stamps')::int, least((content->>'stamps')::int + $2::int, (content->>'stampsNeeded')::int)))
              ),
              '{note}',
              to_jsonb($3::text)
            )`;

  const res = await q.query<CardRow>(
    `update cards
        set content = ${contentSql},
            version = version + 1,
            updated_ms = $4,
            silent_update = $5
      where serial = $1
      returning *`,
    [serial, stamps, note, now, silent],
  );
  if (!res.rows[0]) return null;
  await q.query("delete from rendered where serial = $1", [serial]);
  return res.rows[0];
}

export async function addBonusStamps(
  serial: string,
  count: number,
  note: string,
  now: number,
  options: BonusStampOptions = {},
): Promise<CardRow | null> {
  const pg = await db();
  return addBonusStampsWith(pg, serial, count, note, now, options);
}

/** A gift stamp. It does not count as a visit. */
export async function addBonusStamp(
  serial: string,
  note: string,
  now: number,
  options: BonusStampOptions = {},
): Promise<CardRow | null> {
  return addBonusStamps(serial, 1, note, now, options);
}

/** A silent gift stamp (e.g. birthday stamp for a member not opted in to marketing). */
export async function addSilentBonusStamp(
  serial: string,
  note: string,
  now: number,
): Promise<CardRow | null> {
  return addBonusStamps(serial, 1, note, now, { setMessage: false, silent: true });
}

/** A campaign message. It sits on the back of the card and pushes an update. */
export async function setCardMessage(serial: string, text: string, now: number): Promise<CardRow | null> {
  const pg = await db();
  const res = await pg.query<CardRow>(
    `update cards
        set content = jsonb_set(
              jsonb_set(content, '{message}', to_jsonb($2::text)),
              '{note}',
              to_jsonb($2::text)
            ),
            version = version + 1,
            updated_ms = $3,
            silent_update = false
      where serial = $1
      returning *`,
    [serial, text, now],
  );
  if (!res.rows[0]) return null;
  await pg.query("delete from rendered where serial = $1", [serial]);
  return res.rows[0];
}

export async function claimWinback(serial: string, now: number, cutoffMs: number): Promise<boolean> {
  const pg = await db();
  const res = await pg.query<{ serial: string }>(
    "update cards set last_winback_ms = $2 where serial = $1 and last_winback_ms < $3 returning serial",
    [serial, now, cutoffMs],
  );
  return Boolean(res.rows[0]);
}

export async function markWinback(serial: string, now: number) {
  const pg = await db();
  await pg.query("update cards set last_winback_ms = $2 where serial = $1", [serial, now]);
}

export async function claimSecondVisitBooster(serial: string, now: number): Promise<boolean> {
  const pg = await db();
  const res = await pg.query<{ serial: string }>(
    "update cards set last_second_visit_ms = $2 where serial = $1 and last_second_visit_ms = 0 returning serial",
    [serial, now],
  );
  return Boolean(res.rows[0]);
}

export async function markSecondVisitBooster(serial: string, now: number) {
  const pg = await db();
  await pg.query("update cards set last_second_visit_ms = $2 where serial = $1", [serial, now]);
}

export async function markScratchReveal(serial: string, now: number): Promise<boolean> {
  const pg = await db();
  const res = await pg.query<{ serial: string }>(
    "update cards set scratch_revealed_ms = $2 where serial = $1 and scratch_revealed_ms = 0 returning serial",
    [serial, now],
  );
  return Boolean(res.rows[0]);
}

export async function claimBirthdayYear(serial: string, year: number): Promise<boolean> {
  const pg = await db();
  const res = await pg.query<{ serial: string }>(
    "update cards set birthday_year = $2 where serial = $1 and coalesce(birthday_year, 0) <> $2 returning serial",
    [serial, year],
  );
  return Boolean(res.rows[0]);
}

export async function markBirthdayYear(serial: string, year: number) {
  const pg = await db();
  await pg.query("update cards set birthday_year = $2 where serial = $1", [serial, year]);
}

export async function recordStamp(
  input: {
    shopId: string;
    serial: string;
    staffId: string;
    step: number;
    code: string;
    now: number;
    locationId?: string | null;
    /** The card before the write, so a wrong stamp can be undone. */
    snapshot?: { content: unknown; visits: number };
  },
  exec?: Queryable,
): Promise<string> {
  const pg = exec ?? (await db());
  const id = randomUUID();
  await pg.query(
    `insert into stamps (id, shop_id, card_serial, staff_id, step, code, created_ms, location_id, before_content, before_visits)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)`,
    [
      id,
      input.shopId,
      input.serial,
      input.staffId,
      input.step,
      input.code,
      input.now,
      input.locationId || null,
      input.snapshot ? JSON.stringify(input.snapshot.content) : null,
      input.snapshot?.visits ?? null,
    ],
  );
  return id;
}

/** One row for every reward handed over. The dashboard counts these. */
export async function recordRedemption(
  input: {
    shopId: string;
    serial: string;
    reward: string;
    stamps: number;
    staffId: string;
    now: number;
    detail?: Record<string, unknown>;
  },
  exec?: Queryable,
) {
  const pg = exec ?? (await db());
  await pg.query(
    `insert into redemptions (id, shop_id, card_serial, reward, stamps, staff_id, redeemed_ms, detail)
     values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
    [
      randomUUID(),
      input.shopId,
      input.serial,
      input.reward,
      input.stamps,
      input.staffId,
      input.now,
      input.detail ? JSON.stringify(input.detail) : null,
    ],
  );
}

/**
 * Coupon use is one atomic write. It works once, before its expiry, and the
 * old code cannot be replayed. Returns null when no row changed.
 */
export async function useCouponCard(
  serial: string,
  step: number,
  now: number,
  exec?: Queryable,
): Promise<CardRow | null> {
  const pg = exec ?? (await db());
  const res = await pg.query<CardRow>(
    `update cards
        set content = content || jsonb_build_object('couponUsedMs', $3::bigint),
            version = version + 1,
            visits = visits + 1,
            last_step = $2,
            last_stamp_ms = $3,
            updated_ms = $3,
            silent_update = false
      where serial = $1
        and card_type = 'coupon'
        and (content->>'couponUsedMs') is null
        and (content->>'validUntilMs' is null or (content->>'validUntilMs')::bigint > $3)
        and last_step < $2
      returning *`,
    [serial, step, now],
  );
  if (!res.rows[0]) return null;
  await pg.query("delete from rendered where serial = $1", [serial]);
  return res.rows[0];
}

/** A level visit adds one uncapped visit; the level is read from the count. */
export async function addLevelVisit(
  serial: string,
  step: number,
  now: number,
  cooldownMs: number,
  note: string,
  exec?: Queryable,
): Promise<CardRow | null> {
  const pg = exec ?? (await db());
  const res = await pg.query<CardRow>(
    `update cards
        set content = jsonb_set(
              jsonb_set(content, '{stamps}', to_jsonb(coalesce((content->>'stamps')::int, 0) + 1)),
              '{note}', to_jsonb($5::text)
            ),
            version = version + 1,
            visits = visits + 1,
            last_step = $2,
            last_stamp_ms = $3,
            updated_ms = $3,
            silent_update = false
      where serial = $1
        and card_type = 'levels'
        and last_step < $2
        and last_stamp_ms <= ($3::double precision - $4::double precision)
      returning *`,
    [serial, step, now, cooldownMs, note],
  );
  if (!res.rows[0]) return null;
  await pg.query("delete from rendered where serial = $1", [serial]);
  return res.rows[0];
}

/** The member's prize from the wheel. Only the first spin counts. */
export async function setSpinPrize(serial: string, prize: string, now: number): Promise<CardRow | null> {
  const pg = await db();
  const res = await pg.query<CardRow>(
    `update cards
        set content = content || jsonb_build_object('spinPrize', $2::text, 'spinWonMs', $3::bigint),
            version = version + 1,
            updated_ms = $3,
            silent_update = false
      where serial = $1
        and card_type = 'spin'
        and (content->>'spinPrize') is null
        and coalesce((content->>'stamps')::int, 0) >= coalesce((content->>'stampsNeeded')::int, 1)
      returning *`,
    [serial, prize, now],
  );
  if (!res.rows[0]) return null;
  await pg.query("delete from rendered where serial = $1", [serial]);
  return res.rows[0];
}

/** Hand the prize over and start a new card. */
export async function redeemSpinCard(
  serial: string,
  now: number,
  exec?: Queryable,
): Promise<CardRow | null> {
  const pg = exec ?? (await db());
  const res = await pg.query<CardRow>(
    `update cards
        set content = (content || jsonb_build_object('stamps', 0, 'spinPrize', null)) - 'spinWonMs',
            version = version + 1,
            last_stamp_ms = 0,
            updated_ms = $2,
            silent_update = false
      where serial = $1
        and card_type = 'spin'
        and (content->>'spinPrize') is not null
        and coalesce((content->>'stamps')::int, 0) >= coalesce((content->>'stampsNeeded')::int, 1)
      returning *`,
    [serial, now],
  );
  if (!res.rows[0]) return null;
  await pg.query("delete from rendered where serial = $1", [serial]);
  return res.rows[0];
}

/** Add a prepaid top-up, with the shop's bonus. */
export async function topUpCard(
  serial: string,
  amountCents: number,
  bonusCents: number,
  now: number,
  exec?: Queryable,
): Promise<CardRow | null> {
  const pg = exec ?? (await db());
  const added = Math.max(0, Math.round(amountCents)) + Math.max(0, Math.round(bonusCents));
  const res = await pg.query<CardRow>(
    `update cards
        set content = jsonb_set(
              content,
              '{balanceCents}',
              to_jsonb(coalesce((content->>'balanceCents')::int, 0) + $2::int)
            ) || jsonb_build_object('lastTopUpMs', $3::bigint),
            version = version + 1,
            updated_ms = $3,
            silent_update = false
      where serial = $1 and card_type = 'prepaid'
      returning *`,
    [serial, added, now],
  );
  if (!res.rows[0]) return null;
  await pg.query("delete from rendered where serial = $1", [serial]);
  return res.rows[0];
}

/** Pay from the balance. The balance can never go below zero. */
export async function chargePrepaidCard(
  serial: string,
  amountCents: number,
  now: number,
  exec?: Queryable,
): Promise<CardRow | null> {
  const pg = exec ?? (await db());
  const amount = Math.max(1, Math.round(amountCents));
  const res = await pg.query<CardRow>(
    `update cards
        set content = jsonb_set(
              content,
              '{balanceCents}',
              to_jsonb((content->>'balanceCents')::int - $2::int)
            ) || jsonb_build_object('lastChargeMs', $3::bigint),
            version = version + 1,
            visits = visits + 1,
            updated_ms = $3,
            silent_update = false
      where serial = $1
        and card_type = 'prepaid'
        and coalesce((content->>'balanceCents')::int, 0) >= $2::int
      returning *`,
    [serial, amount, now],
  );
  if (!res.rows[0]) return null;
  await pg.query("delete from rendered where serial = $1", [serial]);
  return res.rows[0];
}

/** Start or renew a membership. Unused visits carry over, up to one extra period. */
export async function activateMembership(
  serial: string,
  visits: number,
  days: number,
  priceCents: number,
  period: "month" | "week",
  now: number,
  exec?: Queryable,
): Promise<CardRow | null> {
  const pg = exec ?? (await db());
  const allowed = Math.max(1, Math.round(visits));
  const res = await pg.query<CardRow>(
    `update cards
        set content = content || jsonb_build_object(
              'visitsLeft', least($2::int * 2, case
                when coalesce((content->>'periodEndMs')::bigint, 0) > $4::bigint
                then coalesce((content->>'visitsLeft')::int, 0) + $2::int
                else $2::int
              end),
              'visitsPerPeriod', $2::int,
              'period', $5::text,
              'periodEndMs', greatest($4::bigint, coalesce((content->>'periodEndMs')::bigint, 0)) + ($3::bigint * 86400000),
              'membershipPriceCents', $6::int
            ),
            version = version + 1,
            updated_ms = $4,
            silent_update = false
      where serial = $1 and card_type = 'membership'
      returning *`,
    [serial, allowed, days, now, period, priceCents],
  );
  if (!res.rows[0]) return null;
  await pg.query("delete from rendered where serial = $1", [serial]);
  return res.rows[0];
}

/** One membership check-in. The period must be active and have visits left. */
export async function useMembershipVisit(
  serial: string,
  step: number,
  now: number,
  cooldownMs: number,
  exec?: Queryable,
): Promise<CardRow | null> {
  const pg = exec ?? (await db());
  const res = await pg.query<CardRow>(
    `update cards
        set content = jsonb_set(
              content,
              '{visitsLeft}',
              to_jsonb((content->>'visitsLeft')::int - 1)
            ) || jsonb_build_object('note', 'One visit used. ' || ((content->>'visitsLeft')::int - 1) || ' left.'),
            version = version + 1,
            visits = visits + 1,
            last_step = case when $2::int > 0 then $2 else last_step end,
            last_stamp_ms = $3,
            updated_ms = $3,
            silent_update = false
      where serial = $1
        and card_type = 'membership'
        and coalesce((content->>'periodEndMs')::bigint, 0) > $3::bigint
        and coalesce((content->>'visitsLeft')::int, 0) > 0
        and ($2::int = 0 or last_step < $2)
        and ($2::int = 0 or last_stamp_ms <= ($3::double precision - $4::double precision))
      returning *`,
    [serial, step, now, cooldownMs],
  );
  if (!res.rows[0]) return null;
  await pg.query("delete from rendered where serial = $1", [serial]);
  return res.rows[0];
}

/** Sell a visit pack. A new pack replaces the old dates. */
export async function sellPack(
  serial: string,
  visits: number,
  days: number,
  priceCents: number,
  now: number,
  exec?: Queryable,
): Promise<CardRow | null> {
  const pg = exec ?? (await db());
  const total = Math.max(1, Math.round(visits));
  const res = await pg.query<CardRow>(
    `update cards
        set content = content || jsonb_build_object(
              'visitsLeft', $2::int,
              'packVisits', $2::int,
              'packEndMs', $3::bigint + ($4::bigint * 86400000),
              'packPriceCents', $5::int
            ),
            version = version + 1,
            updated_ms = $3,
            silent_update = false
      where serial = $1 and card_type = 'pack'
      returning *`,
    [serial, total, now, days, priceCents],
  );
  if (!res.rows[0]) return null;
  await pg.query("delete from rendered where serial = $1", [serial]);
  return res.rows[0];
}

/** One pack visit. It must be inside the pack's end date. */
export async function usePackVisit(
  serial: string,
  step: number,
  now: number,
  cooldownMs: number,
  exec?: Queryable,
): Promise<CardRow | null> {
  const pg = exec ?? (await db());
  const res = await pg.query<CardRow>(
    `update cards
        set content = jsonb_set(
              content,
              '{visitsLeft}',
              to_jsonb((content->>'visitsLeft')::int - 1)
            ) || jsonb_build_object('note', 'One visit used. ' || ((content->>'visitsLeft')::int - 1) || ' left.'),
            version = version + 1,
            visits = visits + 1,
            last_step = case when $2::int > 0 then $2 else last_step end,
            last_stamp_ms = $3,
            updated_ms = $3,
            silent_update = false
      where serial = $1
        and card_type = 'pack'
        and coalesce((content->>'packEndMs')::bigint, 0) > $3::bigint
        and coalesce((content->>'visitsLeft')::int, 0) > 0
        and ($2::int = 0 or last_step < $2)
        and ($2::int = 0 or last_stamp_ms <= ($3::double precision - $4::double precision))
      returning *`,
    [serial, step, now, cooldownMs],
  );
  if (!res.rows[0]) return null;
  await pg.query("delete from rendered where serial = $1", [serial]);
  return res.rows[0];
}

export async function redeemCard(
  serial: string,
  now: number,
  exec?: Queryable,
): Promise<CardRow | null> {
  const pg = exec ?? (await db());
  const res = await pg.query<CardRow>(
    `update cards
        set content = jsonb_set(content, '{stamps}', '0'::jsonb),
            version = version + 1,
            last_stamp_ms = 0,
            updated_ms = $2,
            silent_update = false
      where serial = $1
        and coalesce((content->>'stamps')::int, 0) >= greatest(1, coalesce((content->>'stampsNeeded')::int, 1))
      returning *`,
    [serial, now],
  );
  if (!res.rows[0]) return null;
  await pg.query("delete from rendered where serial = $1", [serial]);
  return res.rows[0];
}

export function checkAuth(card: CardRow, header: string | null): boolean {
  if (!header) return false;
  const value = header.trim().replace(/^ApplePass\s+/i, "");
  const a = Buffer.from(value);
  const b = Buffer.from(card.auth_token);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** The member page token, compared in constant time. */
export function checkCardToken(
  card: Pick<CardRow, "code_token">,
  token: string | null | undefined,
): boolean {
  if (!token || !card.code_token) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(card.code_token);
  return a.length === b.length && timingSafeEqual(a, b);
}

// --- rendered pass cache ----------------------------------------------------

export type CachedPass = { version: number; baseUrl: string; bytes: string; buildMs: number };

export async function getCachedPass(serial: string): Promise<CachedPass | null> {
  const pg = await db();
  const res = await pg.query<CachedPass>(
    "select version, base_url as \"baseUrl\", bytes, build_ms as \"buildMs\" from rendered where serial = $1",
    [serial],
  );
  return res.rows[0] ?? null;
}

export async function putCachedPass(
  serial: string,
  version: number,
  baseUrl: string,
  bytes: Buffer,
  buildMs: number,
) {
  const pg = await db();
  await pg.query(
    `insert into rendered (serial, version, base_url, bytes, build_ms, built_ms)
     values ($1, $2, $3, $4, $5, $6)
     on conflict (serial) do update
       set version = excluded.version,
           base_url = excluded.base_url,
           bytes = excluded.bytes,
           build_ms = excluded.build_ms,
           built_ms = excluded.built_ms`,
    [serial, version, baseUrl, bytes.toString("base64"), buildMs, Date.now()],
  );
}

// --- device registrations (Apple pass web service) --------------------------

export type Registration = { device_id: string; push_token: string; card_serial: string };

export async function registerDevice(
  serial: string,
  deviceId: string,
  passTypeId: string,
  pushToken: string,
) {
  const pg = await db();
  await pg.query(
    `insert into registrations (device_id, pass_type_id, card_serial, push_token, created_ms)
     values ($1, $2, $3, $4, $5)
     on conflict (device_id, card_serial) do update set push_token = excluded.push_token`,
    [deviceId, passTypeId, serial, pushToken, Date.now()],
  );
}

export async function unregisterDevice(serial: string, deviceId: string) {
  const pg = await db();
  await pg.query("delete from registrations where device_id = $1 and card_serial = $2", [
    deviceId,
    serial,
  ]);
}

export async function registrationsFor(serial: string): Promise<Registration[]> {
  const pg = await db();
  const res = await pg.query<Registration>(
    "select device_id, push_token, card_serial from registrations where card_serial = $1",
    [serial],
  );
  return res.rows;
}

export async function updatedSince(
  deviceId: string,
  passTypeId: string,
  sinceMs: number,
): Promise<{ serials: string[]; lastUpdated: number }> {
  const pg = await db();
  const res = await pg.query<{ card_serial: string; updated_ms: number }>(
    `select r.card_serial, c.updated_ms
       from registrations r
       join cards c on c.serial = r.card_serial
      where r.device_id = $1 and r.pass_type_id = $2 and c.updated_ms > $3
      order by c.updated_ms desc`,
    [deviceId, passTypeId, sinceMs],
  );
  const lastUpdated = res.rows.reduce((max, row) => Math.max(max, Number(row.updated_ms)), 0);
  return { serials: res.rows.map((row) => row.card_serial), lastUpdated };
}

// --- activity log -----------------------------------------------------------

export type EventRow = {
  id: string;
  kind: string;
  message: string;
  card_serial: string | null;
  created_ms: number;
};

export async function logEvent(kind: string, message: string, cardSerial?: string) {
  try {
    const pg = await db();
    await pg.query(
      "insert into events (id, kind, message, card_serial, created_ms) values ($1, $2, $3, $4, $5)",
      [randomUUID(), kind, message, cardSerial ?? null, Date.now()],
    );
  } catch {
    // Logging must never break a pass request.
  }
}

export async function recentEvents(limit = 10): Promise<EventRow[]> {
  const pg = await db();
  const res = await pg.query<EventRow>(
    "select * from events order by created_ms desc limit $1",
    [limit],
  );
  return res.rows;
}
