import { randomBytes, randomUUID } from "node:crypto";
import { asCardKind, type CardKind } from "./cards/kind";
import {
  levelsFor,
  membershipPlan,
  packPlan,
  prepaidBonus,
  spinPrizes,
} from "./cards/wallet";
import { db } from "./db";
import type { CardColors, CardLocation, CardRow, CardState } from "./pass/types";

export type HappyHourSchedule = {
  days: number[];
  startHour: number;
  endHour: number;
};

export type Shop = {
  id: string;
  slug: string;
  name: string;
  reward: string;
  stamps_needed: number;
  colors: CardColors;
  code_secret: string;
  welcome_stamp: boolean;
  quiet_start: number;
  quiet_end: number;
  messages_per_week: number;
  timezone: string;
  halfway_gift: boolean;
  birthday_bonus: boolean;
  winback: boolean;
  second_visit_booster: boolean;
  avg_visit_cents: number;
  double_stamps: boolean;
  happy_hour: HappyHourSchedule | null;
  webhook_url: string | null;
  webhook_secret: string | null;
  google_review_url: string | null;
  review_after_visits: number;
  referral_stamps: number;
  card_type: CardKind;
  card_config: Record<string, unknown>;
  created_ms: number;
};

export type ShopLocation = {
  id: string;
  shop_id: string;
  name: string;
  latitude: number;
  longitude: number;
  radius: number;
  created_ms: number;
};

export type StaffMember = {
  id: string;
  shop_id: string;
  email: string;
  name: string;
  role: string;
  password_hash: string;
  created_ms: number;
};

export type StampRow = {
  id: string;
  serial: string;
  memberName: string;
  staffName: string | null;
  code: string;
  createdMs: number;
};

export type ShopCard = {
  serial: string;
  memberCode: string;
  memberName: string;
  codeToken: string | null;
};

export const DEFAULT_COLORS: CardColors = {
  background: "#111111",
  foreground: "#F6F4EE",
  accent: "#C9F25A",
};

// No O/0 or I/1, so a member code can be read out loud.
const MEMBER_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function newMemberCode(): string {
  const bytes = randomBytes(6);
  return Array.from(bytes, (byte) => MEMBER_CODE_ALPHABET[byte % MEMBER_CODE_ALPHABET.length]).join("");
}

export function normaliseMemberCode(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}

function normaliseShop(row: Shop): Shop {
  return {
    ...row,
    card_type: asCardKind(row.card_type),
    card_config: row.card_config ?? {},
    second_visit_booster: row.second_visit_booster ?? true,
    avg_visit_cents: Number(row.avg_visit_cents ?? 0),
    double_stamps: Boolean(row.double_stamps),
    happy_hour: row.happy_hour ?? null,
    webhook_url: row.webhook_url ?? null,
    webhook_secret: row.webhook_secret ?? null,
    created_ms: Number(row.created_ms ?? 0),
  };
}

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function isHappyHourNow(
  schedule: HappyHourSchedule | null | undefined,
  timezone: string,
  now = Date.now(),
): boolean {
  if (!schedule || !Array.isArray(schedule.days) || schedule.days.length === 0) return false;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      hour: "numeric",
      hour12: false,
      timeZone: timezone,
    }).formatToParts(new Date(now));
    const weekday = parts.find((p) => p.type === "weekday")?.value ?? "";
    const hourRaw = Number(parts.find((p) => p.type === "hour")?.value ?? -1);
    const hour = hourRaw === 24 ? 0 : hourRaw;
    const day = WEEKDAY_INDEX[weekday];
    if (day === undefined || Number.isNaN(hour)) return false;
    if (schedule.startHour < schedule.endHour) {
      return schedule.days.includes(day) && hour >= schedule.startHour && hour < schedule.endHour;
    }
    if (schedule.startHour > schedule.endHour) {
      const yesterday = (day + 6) % 7;
      return (
        (schedule.days.includes(day) && hour >= schedule.startHour) ||
        (schedule.days.includes(yesterday) && hour < schedule.endHour)
      );
    }
    return false;
  } catch {
    return false;
  }
}

export function isDoubleStampsActive(
  shop: Pick<Shop, "double_stamps" | "happy_hour" | "timezone">,
  now = Date.now(),
): boolean {
  return Boolean(shop.double_stamps) || isHappyHourNow(shop.happy_hour, shop.timezone, now);
}

export async function getShop(id: string): Promise<Shop | null> {
  const pg = await db();
  const res = await pg.query<Shop>("select * from shops where id = $1", [id]);
  return res.rows[0] ? normaliseShop(res.rows[0]) : null;
}

export async function getShopBySlug(slug: string): Promise<Shop | null> {
  const pg = await db();
  const res = await pg.query<Shop>("select * from shops where slug = $1", [slug]);
  return res.rows[0] ? normaliseShop(res.rows[0]) : null;
}

export async function listLocations(shopId: string): Promise<ShopLocation[]> {
  const pg = await db();
  const res = await pg.query<ShopLocation>(
    "select * from locations where shop_id = $1 order by created_ms asc",
    [shopId],
  );
  return res.rows;
}

export async function insertLocation(
  shopId: string,
  input: { name: string; latitude: number; longitude: number; radius: number },
): Promise<ShopLocation> {
  const pg = await db();
  const id = randomUUID();
  await pg.query(
    `insert into locations (id, shop_id, name, latitude, longitude, radius, created_ms)
     values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (shop_id, name) do update
       set latitude = excluded.latitude,
           longitude = excluded.longitude,
           radius = excluded.radius`,
    [id, shopId, input.name, input.latitude, input.longitude, input.radius, Date.now()],
  );
  const created = await pg.query<ShopLocation>("select * from locations where shop_id = $1 and name = $2", [shopId, input.name]);
  return created.rows[0];
}

export async function resolveShopLocationId(
  shopId: string,
  locationId: string | null | undefined,
): Promise<string | null> {
  const id = locationId?.trim();
  if (!id) return null;
  const pg = await db();
  const res = await pg.query<{ id: string }>(
    "select id from locations where id = $1 and shop_id = $2",
    [id, shopId],
  );
  return res.rows[0]?.id ?? null;
}

export async function deleteLocation(shopId: string, id: string) {
  const pg = await db();
  await pg.query("delete from locations where id = $1 and shop_id = $2", [id, shopId]);
}

export async function listStaff(shopId: string): Promise<StaffMember[]> {
  const pg = await db();
  const res = await pg.query<StaffMember>(
    "select * from staff where shop_id = $1 order by created_ms asc",
    [shopId],
  );
  return res.rows;
}

export async function findStaffByEmail(email: string): Promise<StaffMember | null> {
  const pg = await db();
  const res = await pg.query<StaffMember>("select * from staff where lower(email) = lower($1)", [email]);
  return res.rows[0] ?? null;
}

export async function insertStaff(input: {
  shopId: string;
  email: string;
  name: string;
  role: string;
  passwordHash: string;
}): Promise<StaffMember> {
  const pg = await db();
  const id = randomUUID();
  const email = input.email.trim().toLowerCase();
  await pg.query(
    `insert into staff (id, shop_id, email, name, role, password_hash, created_ms)
     values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (email) do nothing`,
    [id, input.shopId, email, input.name.trim(), input.role, input.passwordHash, Date.now()],
  );
  const created = await pg.query<StaffMember>("select * from staff where email = $1", [email]);
  return created.rows[0];
}

export async function updateShop(
  shopId: string,
  patch: {
    name: string;
    reward: string;
    stampsNeeded: number;
    colors: CardColors;
    welcomeStamp: boolean;
    quietStart: number;
    quietEnd: number;
    messagesPerWeek: number;
    timezone: string;
    halfwayGift: boolean;
    birthdayBonus: boolean;
    winback: boolean;
    secondVisitBooster?: boolean;
    avgVisitCents?: number;
    doubleStamps?: boolean;
    happyHour?: HappyHourSchedule | null;
    webhookUrl?: string;
    webhookSecret?: string;
    googleReviewUrl: string;
    reviewAfterVisits: number;
    referralStamps: number;
    config?: Record<string, unknown>;
  },
): Promise<Shop | null> {
  const pg = await db();
  const happyHourParam =
    patch.happyHour === undefined
      ? null
      : patch.happyHour === null
        ? "null"
        : JSON.stringify(patch.happyHour);

  const res = await pg.query<Shop>(
    `update shops
        set name = $2,
            reward = $3,
            stamps_needed = $4,
            colors = $5::jsonb,
            welcome_stamp = $6,
            quiet_start = $7,
            quiet_end = $8,
            messages_per_week = $9,
            timezone = $10,
            halfway_gift = $11,
            birthday_bonus = $12,
            winback = $13,
            google_review_url = nullif($14, ''),
            review_after_visits = $15,
            referral_stamps = $16,
            card_config = case when $17::jsonb is null then card_config else $17::jsonb end,
            second_visit_booster = coalesce($18, second_visit_booster),
            avg_visit_cents = coalesce($19, avg_visit_cents),
            double_stamps = coalesce($20, double_stamps),
            webhook_url = case when $21::text is null then webhook_url else nullif($21::text, '') end,
            webhook_secret = case when $22::text is null then webhook_secret else nullif($22::text, '') end,
            happy_hour = case
              when $23::text is null then happy_hour
              when $23::text = 'null' then null
              else $23::jsonb
            end
      where id = $1
      returning *`,
    [
      shopId,
      patch.name,
      patch.reward,
      patch.stampsNeeded,
      JSON.stringify(patch.colors),
      patch.welcomeStamp,
      patch.quietStart,
      patch.quietEnd,
      patch.messagesPerWeek,
      patch.timezone,
      patch.halfwayGift,
      patch.birthdayBonus,
      patch.winback,
      patch.googleReviewUrl,
      patch.reviewAfterVisits,
      patch.referralStamps,
      patch.config ? JSON.stringify(patch.config) : null,
      patch.secondVisitBooster ?? null,
      patch.avgVisitCents ?? null,
      patch.doubleStamps ?? null,
      patch.webhookUrl ?? null,
      patch.webhookSecret ?? null,
      happyHourParam,
    ],
  );
  return res.rows[0] ? normaliseShop(res.rows[0]) : null;
}

export async function setShopDoubleStamps(shopId: string, enabled: boolean): Promise<Shop | null> {
  const pg = await db();
  const res = await pg.query<Shop>(
    "update shops set double_stamps = $2 where id = $1 returning *",
    [shopId, enabled],
  );
  return res.rows[0] ? normaliseShop(res.rows[0]) : null;
}

export async function allShops(): Promise<Shop[]> {
  const pg = await db();
  const res = await pg.query<Shop>("select * from shops order by created_ms asc");
  return res.rows.map(normaliseShop);
}

/** All locations in the shape the pass and the card need. */
export function locationsForPass(locations: ShopLocation[], shopName: string): CardLocation[] {
  return locations.map((location) => ({
    latitude: location.latitude,
    longitude: location.longitude,
    radius: location.radius,
    text: `You are near ${shopName}`,
  }));
}

/**
 * Copy the shop settings into every card of the shop.
 *
 * Each card is locked, read again and changed in its own short transaction,
 * and only the fields that come from the shop settings are replaced. Stamps,
 * points, balance, visits left, coupon use and bought expiry dates stay as
 * they are when the card is locked, so a visit, top-up or redemption made
 * while the settings are saved is never overwritten by an older copy.
 *
 * Cards are done one at a time in serial order, so two saves of the same shop
 * lock cards in the same order. If a save stops part way, the cards already
 * done keep the new settings and the rest keep the old ones. Saving again is
 * safe: it copies the same settings once more.
 *
 * The cached pass rows go away in the same transaction as the card change, so
 * the next download signs a fresh pass. Returns the serials that changed.
 */
export async function syncShopToCards(shop: Shop, locations: ShopLocation[]): Promise<string[]> {
  const pg = await db();
  const rows = await pg.query<{ serial: string }>(
    "select serial from cards where shop_id = $1 order by serial asc",
    [shop.id],
  );

  const serials: string[] = [];
  for (const { serial } of rows.rows) {
    const changed = await pg.transaction(async (tx) => {
      const locked = await tx.query<{ serial: string; card_type: CardKind; content: CardState }>(
        "select serial, card_type, content from cards where serial = $1 and shop_id = $2 for update",
        [serial, shop.id],
      );
      const row = locked.rows[0];
      if (!row) return false;

      const content = settingsOnCard(row.card_type, row.content, shop, locations);
      await tx.query(
        "update cards set content = $2::jsonb, version = version + 1, updated_ms = $3, silent_update = false where serial = $1 and shop_id = $4",
        [serial, JSON.stringify(content), Date.now(), shop.id],
      );
      await tx.query("delete from rendered where serial = $1", [serial]);
      return true;
    });
    if (changed) serials.push(serial);
  }
  return serials;
}

/**
 * A pack or membership size on a card that was sold stays as it was sold when
 * the shop makes the size smaller. The new, smaller size is used at the next
 * sale or renewal, which writes the shop size onto the card. A larger size
 * still shows on every card at once, as before.
 */
function keptSize(onCard: unknown, fromShop: number): number {
  const sold = Number(onCard);
  return Number.isFinite(sold) && sold > fromShop ? sold : fromShop;
}

/** The card content with the shop settings copied in. Progress and value are kept. */
function settingsOnCard(
  kind: CardKind,
  current: CardState,
  shop: Shop,
  locations: ShopLocation[],
): CardState {
  const details = typeof shop.card_config.details === "string" ? shop.card_config.details : "";
  const rewardPoints =
    Number.isInteger(shop.card_config.rewardPoints) && Number(shop.card_config.rewardPoints) >= 2
      ? Number(shop.card_config.rewardPoints)
      : 60;
  const pointsPerVisit =
    Number.isInteger(shop.card_config.pointsPerVisit) && Number(shop.card_config.pointsPerVisit) > 0
      ? Number(shop.card_config.pointsPerVisit)
      : 10;

  const content: CardState = {
    ...current,
    shopName: shop.name,
    shopSlug: shop.slug,
    reward: shop.reward,
    colors: shop.colors,
    locations: locationsForPass(locations, shop.name),
  };
  delete content.location;

  if (kind === "coupon") {
    content.stampsNeeded = 1;
    content.couponTitle = shop.reward;
    content.couponDetails = details;
  } else if (kind === "points") {
    content.stampsNeeded = rewardPoints;
    content.pointsNeeded = rewardPoints;
    content.pointsPerVisit = pointsPerVisit;
  } else if (kind === "spin") {
    content.stampsNeeded = shop.stamps_needed;
    content.spinPrizes = spinPrizes(shop);
  } else if (kind === "levels") {
    content.stampsNeeded = 1_000_000;
    content.levels = levelsFor(shop);
  } else if (kind === "prepaid") {
    content.stampsNeeded = 1;
    content.bonusPercent = prepaidBonus(shop);
  } else if (kind === "membership") {
    const membership = membershipPlan(shop);
    content.stampsNeeded = 1;
    content.membershipName = shop.reward;
    content.visitsPerPeriod = keptSize(current.visitsPerPeriod, membership.visitsPerPeriod);
    content.period = membership.period;
    content.membershipPriceCents = membership.priceCents;
  } else if (kind === "pack") {
    const pack = packPlan(shop);
    content.stampsNeeded = 1;
    content.packName = shop.reward;
    content.packVisits = keptSize(current.packVisits, pack.visits);
    content.packValidDays = pack.validDays;
    content.packPriceCents = pack.priceCents;
  } else {
    content.stampsNeeded = shop.stamps_needed;
  }
  return content;
}

export async function findCardByMemberCode(shopId: string, memberCode: string): Promise<CardRow | null> {
  const pg = await db();
  const res = await pg.query<CardRow>(
    "select * from cards where shop_id = $1 and member_code = $2",
    [shopId, memberCode],
  );
  return res.rows[0] ?? null;
}

export async function shopCards(shopId: string, limit = 4): Promise<ShopCard[]> {
  const pg = await db();
  const res = await pg.query<ShopCard>(
    `select serial,
            member_code as "memberCode",
            content->>'memberName' as "memberName",
            code_token as "codeToken"
       from cards
      where shop_id = $1
      order by member_code asc
      limit $2`,
    [shopId, limit],
  );
  return res.rows;
}

export async function recentStamps(shopId: string, limit = 8): Promise<StampRow[]> {
  const pg = await db();
  const res = await pg.query<StampRow>(
    `select s.id,
            s.card_serial as "serial",
            c.content->>'memberName' as "memberName",
            st.name as "staffName",
            s.code,
            s.created_ms as "createdMs"
       from stamps s
       join cards c on c.serial = s.card_serial
       left join staff st on st.id = s.staff_id
      where s.shop_id = $1 and s.voided_ms is null
      order by s.created_ms desc
      limit $2`,
    [shopId, limit],
  );
  return res.rows;
}

export function demoShopInput() {
  return {
    slug: "marlow-coffee",
    name: "Marlow Coffee",
    reward: "A free flat white",
    stampsNeeded: 8,
    colors: DEFAULT_COLORS,
    codeSecret: randomBytes(32).toString("hex"),
    location: { name: "Panaji", latitude: 15.4989, longitude: 73.8278, radius: 250 },
  };
}

export type CustomerRow = {
  serial: string;
  memberCode: string;
  memberName: string;
  kind: CardKind;
  balanceCents: number | null;
  visitsLeft: number | null;
  visitsPerPeriod: number | null;
  packVisits: number | null;
  couponUsed: boolean;
  validUntilMs: number | null;
  stamps: number;
  needed: number;
  points: number | null;
  pointsNeeded: number | null;
  createdMs: number;
  lastStampMs: number;
  codeToken: string | null;
  referrals: number;
};

/** Count matching customer cards in a shop. */
export async function countCustomers(shopId: string, search = ""): Promise<number> {
  const pg = await db();
  const term = search.trim();
  const res = await pg.query<{ n: number }>(
    `select count(*)::int as n
       from cards
      where shop_id = $1
        and (
          $2 = ''
          or member_code ilike '%' || $2 || '%'
          or content->>'memberName' ilike '%' || $2 || '%'
        )`,
    [shopId, term],
  );
  return Number(res.rows[0]?.n ?? 0);
}

export type CustomerExportRow = {
  serial: string;
  memberCode: string;
  memberName: string;
  kind: CardKind;
  balanceCents: number | null;
  visitsLeft: number | null;
  points: number | null;
  stamps: number;
  needed: number;
  referrals: number;
  createdMs: number;
  lastStampMs: number;
  birthdayMonth: number | null;
  birthdayDay: number | null;
  reviewCount: number;
  lastReviewRating: number | null;
  lastReviewComment: string | null;
  lastReviewMs: number | null;
  lastReviewGoogleClickedMs: number | null;
  messageCount: number;
  lastMessageMs: number | null;
  lastMessageKind: string | null;
  lastMessageText: string | null;
};

/**
 * Fetch one keyset page of complete customer export rows (including birthday,
 * reviews, and messages) with no upper row limit across pages.
 */
export async function listCustomerExportBatch(
  shopId: string,
  options?: {
    search?: string;
    afterCreatedMs?: number | null;
    afterSerial?: string | null;
    batchSize?: number;
  },
): Promise<CustomerExportRow[]> {
  const pg = await db();
  const term = options?.search?.trim() ?? "";
  const afterCreatedMs = options?.afterCreatedMs ?? null;
  const afterSerial = options?.afterSerial ?? null;
  const batchSize = Math.max(1, Math.min(options?.batchSize ?? 500, 1000));

  const res = await pg.query<CustomerExportRow>(
    `with page as (
       select serial,
              member_code as "memberCode",
              content->>'memberName' as "memberName",
              case
                when card_type in ('stamps', 'spin', 'points', 'levels', 'prepaid', 'membership', 'pack', 'coupon')
                then card_type
                else 'stamps'
              end as kind,
              (content->>'balanceCents')::int as "balanceCents",
              (content->>'visitsLeft')::int as "visitsLeft",
              (content->>'stamps')::int as stamps,
              (content->>'stampsNeeded')::int as needed,
              (content->>'points')::int as points,
              coalesce(created_ms, updated_ms) as "createdMs",
              last_stamp_ms as "lastStampMs",
              birthday_month as "birthdayMonth",
              birthday_day as "birthdayDay"
         from cards
        where shop_id = $1
          and (
            $2 = ''
            or member_code ilike '%' || $2 || '%'
            or content->>'memberName' ilike '%' || $2 || '%'
          )
          and (
            $3::double precision is null
            or coalesce(created_ms, updated_ms) < $3::double precision
            or (coalesce(created_ms, updated_ms) = $3::double precision and serial < $4::text)
          )
        order by coalesce(created_ms, updated_ms) desc, serial desc
        limit $5
     )
     select p.*,
            (select count(*)::int from referrals r
              where r.referrer_serial = p.serial and r.status = 'rewarded') as referrals,
            coalesce(rv_agg."reviewCount", 0) as "reviewCount",
            rv_last."lastReviewRating" as "lastReviewRating",
            rv_last."lastReviewComment" as "lastReviewComment",
            rv_agg."lastReviewMs" as "lastReviewMs",
            rv_last."lastReviewGoogleClickedMs" as "lastReviewGoogleClickedMs",
            coalesce(ms_agg."messageCount", 0) as "messageCount",
            ms_agg."lastMessageMs" as "lastMessageMs",
            ms_last."lastMessageKind" as "lastMessageKind",
            ms_last."lastMessageText" as "lastMessageText"
       from page p
       left join lateral (
         select count(*)::int as "reviewCount",
                max(created_ms) as "lastReviewMs"
           from reviews rv
          where rv.card_serial = p.serial
       ) rv_agg on true
       left join lateral (
         select rv.rating as "lastReviewRating",
                rv.comment as "lastReviewComment",
                rv.google_clicked_ms as "lastReviewGoogleClickedMs"
           from reviews rv
          where rv.card_serial = p.serial
          order by rv.created_ms desc, rv.id desc
          limit 1
       ) rv_last on true
       left join lateral (
         select count(*)::int as "messageCount",
                max(sent_ms) as "lastMessageMs"
           from message_sends ms
          where ms.serial = p.serial
       ) ms_agg on true
       left join lateral (
         select ms.kind as "lastMessageKind",
                ms.text as "lastMessageText"
           from message_sends ms
          where ms.serial = p.serial
          order by ms.sent_ms desc, ms.id desc
          limit 1
       ) ms_last on true
      order by p."createdMs" desc, p.serial desc`,
    [shopId, term, afterCreatedMs, afterSerial, batchSize],
  );
  return res.rows;
}

/** Every card in one shop, newest first. Search matches the name or the code. */
export async function listCustomers(shopId: string, search = "", limit = 100): Promise<CustomerRow[]> {
  const pg = await db();
  const term = search.trim();
  const res = await pg.query<CustomerRow>(
    `select serial,
            member_code as "memberCode",
            content->>'memberName' as "memberName",
            case
              when card_type in ('stamps', 'spin', 'points', 'levels', 'prepaid', 'membership', 'pack', 'coupon')
              then card_type
              else 'stamps'
            end as kind,
            (content->>'balanceCents')::int as "balanceCents",
            (content->>'visitsLeft')::int as "visitsLeft",
            (content->>'visitsPerPeriod')::int as "visitsPerPeriod",
            (content->>'packVisits')::int as "packVisits",
            (content->>'couponUsedMs') is not null as "couponUsed",
            (content->>'validUntilMs')::bigint as "validUntilMs",
            (content->>'stamps')::int as stamps,
            (content->>'stampsNeeded')::int as needed,
            (content->>'points')::int as points,
            (content->>'pointsNeeded')::int as "pointsNeeded",
            coalesce(created_ms, updated_ms) as "createdMs",
            last_stamp_ms as "lastStampMs",
            code_token as "codeToken",
            (select count(*)::int from referrals r
              where r.referrer_serial = cards.serial and r.status = 'rewarded') as referrals
       from cards
      where shop_id = $1
        and (
          $2 = ''
          or member_code ilike '%' || $2 || '%'
          or content->>'memberName' ilike '%' || $2 || '%'
        )
      order by coalesce(created_ms, updated_ms) desc
      limit $3`,
    [shopId, term, limit],
  );
  return res.rows.map((row) => ({
    ...row,
    validUntilMs:
      row.validUntilMs !== null && row.validUntilMs !== undefined
        ? Number(row.validUntilMs)
        : null,
    createdMs: Number(row.createdMs ?? 0),
    lastStampMs: Number(row.lastStampMs ?? 0),
  }));
}

export async function createShop(input: ReturnType<typeof demoShopInput>): Promise<Shop> {
  const pg = await db();
  await pg.query(
    // Demo shops keep India time, which they used to get from the column default.
    `insert into shops (id, slug, name, reward, stamps_needed, colors, code_secret, created_ms, timezone)
     values ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, 'Asia/Kolkata')
     on conflict (slug) do nothing`,
    [randomUUID(), input.slug, input.name, input.reward, input.stampsNeeded, JSON.stringify(input.colors), input.codeSecret, Date.now()],
  );
  const shop = await getShopBySlug(input.slug);
  if (!shop) throw new Error("Could not create the demo shop");
  return shop;
}
