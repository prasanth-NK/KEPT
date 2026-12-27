import { randomBytes } from "node:crypto";
import { hashPassword } from "./auth";
import { startMessageRunner } from "./messages/runner";
import { db } from "./db";
import { DEMO_SERIAL, ensureDemoCard } from "./repo";
import {
  createShop,
  demoShopInput,
  getShopBySlug,
  insertLocation,
  insertStaff,
  listLocations,
  listStaff,
  locationsForPass,
  newMemberCode,
  type Shop,
  type ShopLocation,
  type StaffMember,
} from "./shops";
import type { CardRow } from "./pass/types";

export const DEMO_EMAIL = "maya@marlow.test";
export const DEMO_PASSWORD = process.env.DEMO_STAFF_PASSWORD || "stamps1234";

function demoLoginPassword(): string | null {
  const configured = process.env.DEMO_STAFF_PASSWORD?.trim();
  if (configured) return configured;
  return process.env.NODE_ENV === "production" ? null : DEMO_PASSWORD;
}
export const DEMO_SHOP_SLUG = "marlow-coffee";
export const DEMO_REVIEW_URL = "https://g.page/r/marlow-coffee/review";

export const DEMO_COUPON_SLUG = "marlow-coupon";
export const DEMO_COUPON_EMAIL = "maya+coupon@marlow.test";
export const DEMO_COUPON_OFFER = "20% off your first loaf";
export const DEMO_COUPON_DETAILS =
  "Show this card at the counter. One use. Valid 30 days from the day you join.";

export const DEMO_POINTS_SLUG = "marlow-points";
export const DEMO_POINTS_EMAIL = "maya+points@marlow.test";
export const DEMO_POINTS_REWARD = "A free cinnamon bun";
export const DEMO_POINTS_CONFIG = { pointsPerVisit: 25, rewardPoints: 60 };

export const DEMO_SPIN_SLUG = "marlow-spin";
export const DEMO_SPIN_EMAIL = "maya+spin@marlow.test";
export const DEMO_LEVELS_SLUG = "marlow-levels";
export const DEMO_LEVELS_EMAIL = "maya+levels@marlow.test";
export const DEMO_PREPAID_SLUG = "marlow-prepaid";
export const DEMO_PREPAID_EMAIL = "maya+prepaid@marlow.test";
export const DEMO_MEMBERSHIP_SLUG = "marlow-membership";
export const DEMO_MEMBERSHIP_EMAIL = "maya+membership@marlow.test";
export const DEMO_PACK_SLUG = "marlow-pack";
export const DEMO_PACK_EMAIL = "maya+pack@marlow.test";

export const DEMO_WALLET_SLUGS = [
  DEMO_SPIN_SLUG,
  DEMO_LEVELS_SLUG,
  DEMO_PREPAID_SLUG,
  DEMO_MEMBERSHIP_SLUG,
  DEMO_PACK_SLUG,
] as const;

/**
 * The first demo data used Northside and Crumb slugs. A live volume keeps
 * those rows after the code rename, so remove them once. Only the exact seeded
 * slugs are touched; a real shop with another name is never in this list.
 */
const LEGACY_DEMO_SLUGS = [
  "northside-coffee",
  "northside-coupon",
  "northside-points",
  "northside-spin",
  "northside-levels",
  "northside-prepaid",
  "northside-membership",
  "northside-pack",
  // The live verification shop is test data, not a customer shop.
  "live-verify-coffee",
];
const LEGACY_CLEANUP_ID = "demo_cleanup_v1";

export type Seed = {
  shop: Shop;
  locations: ShopLocation[];
  staff: StaffMember;
  card: CardRow;
};

let seedPromise: Promise<Seed | null> | null = null;

/** Runs once per process. In production, starts the message runner without creating demo shops. */
export function ensureSeed(): Promise<Seed | null> {
  if (!seedPromise) {
    seedPromise = seed().catch((error) => {
      seedPromise = null;
      throw error;
    });
  }
  return seedPromise;
}

async function seed(): Promise<Seed | null> {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEMO_SEED !== "1") {
    startMessageRunner();
    return null;
  }
  await removeLegacyDemoShops();

  const existing = await getShopBySlug(DEMO_SHOP_SLUG);
  const shop = existing ?? (await createShop(demoShopInput()));

  let locations = await listLocations(shop.id);
  if (locations.length === 0) {
    await insertLocation(shop.id, demoShopInput().location);
    locations = await listLocations(shop.id);
  }

  let staff = await listStaff(shop.id);
  const demoPassword = demoLoginPassword();
  if (staff.length === 0 && demoPassword) {
    await insertStaff({
      shopId: shop.id,
      email: DEMO_EMAIL,
      name: "Maya D'Souza",
      role: "owner",
      passwordHash: await hashPassword(demoPassword),
    });
    staff = await listStaff(shop.id);
  }

  const card = await ensureDemoCard(shop, locationsForPass(locations, shop.name));
  const migrated = await attachCardToShop(card.serial, shop, locationsForPass(locations, shop.name));

  const pg = await db();

  // Count old visits once, so win-back has a number to work with.
  await pg.query(
    `update cards
        set visits = greatest(visits, (select count(*)::int from stamps s where s.card_serial = cards.serial))
      where visits = 0 and last_stamp_ms > 0`,
  );

  // Demo growth settings. Real shops set these on the Shop page.
  await pg.query(
    "update shops set google_review_url = coalesce(google_review_url, $2) where id = $1",
    [shop.id, DEMO_REVIEW_URL],
  );

  // Every card needs a share code. New cards get one on first view. The demo
  // card goes first, so a full backlog of test cards cannot skip it.
  const missing = await pg.query<{ serial: string }>(
    `select serial from cards
      where referral_code is null
      order by (serial = $1) desc
      limit 200`,
    [DEMO_SERIAL],
  );
  for (const row of missing.rows) {
    try {
      await pg.query(
        `update cards
            set referral_code = $2
          where serial = $1
            and referral_code is null
            and not exists (select 1 from cards c2 where c2.shop_id = cards.shop_id and c2.referral_code = $2)`,
        [row.serial, newMemberCode()],
      );
    } catch {
      // A clash is fine. The member page creates a code on first view.
    }
  }

  await seedCouponShop();
  await seedPointsShop();
  await seedWalletShops();
  await compDemoShops();

  // Birthday, win-back and scheduled messages check once a minute.
  startMessageRunner();

  return { shop, locations, staff: staff[0], card: migrated };
}

/**
 * Cards made in Phase 1 have no shop, no member code and one location object.
 * Fill the new columns once, and move the location into the list.
 */
async function attachCardToShop(
  serial: string,
  shop: Shop,
  locations: ReturnType<typeof locationsForPass>,
): Promise<CardRow> {
  const pg = await db();
  await pg.query(
    `update cards
        set shop_id = coalesce(shop_id, $2),
            member_code = coalesce(member_code, content->>'memberCode'),
            code_secret = coalesce(code_secret, $3),
            code_token = coalesce(code_token, $4),
            created_ms = coalesce(created_ms, updated_ms)
      where serial = $1`,
    [serial, shop.id, randomBytes(32).toString("hex"), randomBytes(24).toString("hex")],
  );

  const before = await pg.query<CardRow>("select * from cards where serial = $1", [serial]);
  const row = before.rows[0];
  if (row && !row.content.locations?.length) {
    await pg.query(
      `update cards
          set content = (content - 'location') || jsonb_build_object('locations', $2::jsonb),
              version = version + 1,
              updated_ms = $3
        where serial = $1`,
      [serial, JSON.stringify(locations), Date.now()],
    );
    await pg.query("delete from rendered where serial = $1", [serial]);
  }

  const after = await pg.query<CardRow>("select * from cards where serial = $1", [serial]);
  return after.rows[0];
}

export function demoCardSerial() {
  return DEMO_SERIAL;
}

async function removeLegacyDemoShops(): Promise<void> {
  const pg = await db();
  const done = await pg.query<{ id: string }>(
    "select id from app_migrations where id = $1",
    [LEGACY_CLEANUP_ID],
  );
  if (done.rows.length) return;

  const shops = await pg.query<{ id: string }>(
    "select id from shops where slug = any($1::text[])",
    [LEGACY_DEMO_SLUGS],
  );
  if (!shops.rows.length) {
    await pg.query(
      "insert into app_migrations (id, applied_ms) values ($1, $2) on conflict do nothing",
      [LEGACY_CLEANUP_ID, Date.now()],
    );
    return;
  }

  const shopIds = shops.rows.map((row) => row.id);
  const owners = await pg.query<{ email: string }>(
    "select email from staff where shop_id = any($1::text[])",
    [shopIds],
  );
  const ownerEmails = owners.rows.map((row) => row.email.toLowerCase());
  const cards = await pg.query<{ serial: string }>(
    "select serial from cards where shop_id = any($1::text[])",
    [shopIds],
  );
  const serials = cards.rows.map((row) => row.serial);

  await pg.transaction(async (tx) => {
    await tx.query("delete from reviews where card_serial = any($1::text[])", [serials]);
    await tx.query(
      "delete from referrals where referrer_serial = any($1::text[]) or referred_serial = any($2::text[])",
      [serials, serials],
    );
    await tx.query("delete from redemptions where card_serial = any($1::text[])", [serials]);
    await tx.query("delete from offer_claims where card_serial = any($1::text[])", [serials]);
    await tx.query("delete from review_invites where card_serial = any($1::text[])", [serials]);
    await tx.query("delete from registrations where card_serial = any($1::text[])", [serials]);
    await tx.query("delete from rendered where serial = any($1::text[])", [serials]);
    await tx.query(
      "delete from stamps where shop_id = any($1::text[]) or card_serial = any($2::text[])",
      [shopIds, serials],
    );
    await tx.query(
      "delete from message_sends where shop_id = any($1::text[]) or serial = any($2::text[])",
      [shopIds, serials],
    );
    await tx.query("delete from events where card_serial = any($1::text[])", [serials]);
    await tx.query("delete from cards where serial = any($1::text[])", [serials]);

    await tx.query("delete from campaigns where shop_id = any($1::text[])", [shopIds]);
    await tx.query("delete from offers where shop_id = any($1::text[])", [shopIds]);
    await tx.query("delete from staff_tokens where shop_id = any($1::text[])", [shopIds]);
    await tx.query("delete from email_outbox where lower(to_email) = any($1::text[])", [
      ownerEmails,
    ]);
    await tx.query("delete from shops where id = any($1::text[])", [shopIds]);
    await tx.query(
      "insert into app_migrations (id, applied_ms) values ($1, $2) on conflict do nothing",
      [LEGACY_CLEANUP_ID, Date.now()],
    );
  });

  console.info(`Removed ${shopIds.length} legacy demo shop(s) and ${serials.length} card(s).`);
}

/**
 * The demo shops do not pay. Without this, their visits would use up the free
 * allowance and the older checks would stop at the pause.
 */
async function compDemoShops(): Promise<void> {
  const pg = await db();
  await pg.query(
    `insert into shop_billing (shop_id, plan, status, provider, comped, updated_ms)
     select id, 'unlimited', 'active', 'none', true, $1
       from shops
      where slug = any($2::text[])
     on conflict (shop_id) do nothing`,
    [
      Date.now(),
      [DEMO_SHOP_SLUG, DEMO_COUPON_SLUG, DEMO_POINTS_SLUG, ...DEMO_WALLET_SLUGS],
    ],
  );
}

/**
 * Phase 7 demos: one shop for each remaining kind. Each has its own login, so
 * the counter cannot mix two kinds. The checks join and act on fresh cards.
 */
async function seedWalletShops(): Promise<void> {
  const input = demoShopInput();
  const shops = [
    {
      type: "spin" as const,
      slug: DEMO_SPIN_SLUG,
      email: DEMO_SPIN_EMAIL,
      name: "Cantina Nueve",
      owner: "Lola Reyes",
      reward: "A free margarita",
      colors: { background: "#2B160F", foreground: "#FFF3E6", accent: "#FF9E55" },
      config: {
        prizes: [
          { label: "A pint on us", weight: 50 },
          { label: "Free nachos", weight: 33 },
          { label: "A free margarita", weight: 17 },
        ],
      },
      stamps: 8,
    },
    {
      type: "levels" as const,
      slug: DEMO_LEVELS_SLUG,
      email: DEMO_LEVELS_EMAIL,
      name: "Fade & Co Barbers",
      owner: "Theo Marsh",
      reward: "15% off every visit",
      colors: { background: "#17201E", foreground: "#F2F6F3", accent: "#BCD8C1" },
      config: {
        levels: [
          { name: "Regular", visits: 0, perk: "Thanks for coming back" },
          { name: "Silver", visits: 5, perk: "A free beard trim with every cut" },
          { name: "Gold", visits: 12, perk: "15% off every visit" },
        ],
      },
      stamps: 1,
    },
    {
      type: "prepaid" as const,
      slug: DEMO_PREPAID_SLUG,
      email: DEMO_PREPAID_EMAIL,
      name: "Common Grounds",
      owner: "Ada Silva",
      reward: "10% extra on every top-up",
      colors: { background: "#10241C", foreground: "#F1F7F2", accent: "#9BE9A8" },
      config: { bonusPercent: 10 },
      stamps: 1,
    },
    {
      type: "membership" as const,
      slug: DEMO_MEMBERSHIP_SLUG,
      email: DEMO_MEMBERSHIP_EMAIL,
      name: "Lumen Nails",
      owner: "Priya Nair",
      reward: "Nail club",
      colors: { background: "#251325", foreground: "#FBF2FB", accent: "#E7B6EA" },
      config: { visitsPerPeriod: 2, period: "month", priceCents: 6500 },
      stamps: 1,
    },
    {
      type: "pack" as const,
      slug: DEMO_PACK_SLUG,
      email: DEMO_PACK_EMAIL,
      name: "Iron Room",
      owner: "Marco Vale",
      reward: "10 class pack",
      colors: { background: "#1B1C2B", foreground: "#F2F3FC", accent: "#B9C1F5" },
      config: { visits: 10, priceCents: 15000, validDays: 180 },
      stamps: 1,
    },
  ];

  for (const item of shops) {
    let shop = await getShopBySlug(item.slug);
    if (!shop) {
      shop = await createShop({
        ...input,
        slug: item.slug,
        name: item.name,
        reward: item.reward,
        colors: item.colors,
        codeSecret: randomBytes(32).toString("hex"),
      });
    }

    const pg = await db();
    await pg.query(
      `update shops
          set card_type = $2,
              card_config = $3::jsonb,
              reward = $4,
              stamps_needed = $5,
              welcome_stamp = false,
              referral_stamps = 0,
              halfway_gift = false,
              birthday_bonus = false,
              winback = true
        where id = $1`,
      [shop.id, item.type, JSON.stringify(item.config), item.reward, item.stamps],
    );

    await pg.query(
      `update shops
          set google_review_url = coalesce(google_review_url, $2),
              review_after_visits = case when google_review_url is null then 5 else review_after_visits end
        where id = $1`,
      [shop.id, DEMO_REVIEW_URL],
    );

    let locations = await listLocations(shop.id);
    if (locations.length === 0) {
      await insertLocation(shop.id, input.location);
      locations = await listLocations(shop.id);
    }

    const staff = await listStaff(shop.id);
    const demoPassword = demoLoginPassword();
    if (staff.length === 0 && demoPassword) {
      await insertStaff({
        shopId: shop.id,
        email: item.email,
        name: item.owner,
        role: "owner",
        passwordHash: await hashPassword(demoPassword),
      });
    }
  }

  await seedExistingPrepaidCard();
}

/**
 * One prepaid card that already holds a balance, on the demo prepaid shop.
 * Prepaid is off for the UK trial, so no new prepaid card can join. This card
 * lets the checks show that an existing balance stays and can still be spent.
 * It is only made on a local or test server, never in production.
 */
async function seedExistingPrepaidCard(): Promise<void> {
  if (process.env.NODE_ENV === "production") return;
  const shop = await getShopBySlug(DEMO_PREPAID_SLUG);
  if (!shop) return;
  const pg = await db();
  const now = Date.now();
  const content = {
    kind: "prepaid",
    shopName: shop.name,
    shopSlug: shop.slug,
    reward: shop.reward,
    stamps: 0,
    stampsNeeded: 1,
    memberName: "Existing Prepaid Guest",
    memberCode: "PREEX1",
    colors: shop.colors,
    locations: [],
    balanceCents: 2000,
    bonusPercent: 10,
  };
  await pg.query(
    `insert into cards
       (serial, pass_type, version, auth_token, content, updated_ms, shop_id, member_code, code_secret, code_token, created_ms,
        visits, join_source, card_type)
     values ($1, 'storeCard', 1, $2, $3::jsonb, $4, $5, 'PREEX1', $6, $7, $4, 0, 'direct', 'prepaid')
     on conflict do nothing`,
    [
      "marlow-prepaid-existing",
      randomBytes(24).toString("hex"),
      JSON.stringify(content),
      now,
      shop.id,
      randomBytes(32).toString("hex"),
      randomBytes(24).toString("hex"),
    ],
  );
}

/**
 * Phase 7 demo: a points shop. One visit adds 25 points. A reward costs 60,
 * so three visits earn one and leave 15 points on the card.
 */
async function seedPointsShop(): Promise<void> {
  const input = demoShopInput();
  let shop = await getShopBySlug(DEMO_POINTS_SLUG);
  if (!shop) {
    shop = await createShop({
      ...input,
      slug: DEMO_POINTS_SLUG,
      name: "Casa Verde",
      reward: DEMO_POINTS_REWARD,
      colors: { background: "#10241C", foreground: "#F1F7F2", accent: "#9BE9A8" },
      codeSecret: randomBytes(32).toString("hex"),
    });
  }

  const pg = await db();
  if (shop.card_type !== "points" || !shop.card_config.pointsPerVisit) {
    await pg.query(
      `update shops
          set card_type = 'points',
              card_config = $2::jsonb,
              reward = $3,
              welcome_stamp = false,
              referral_stamps = 0,
              halfway_gift = false,
              birthday_bonus = false
        where id = $1`,
      [shop.id, JSON.stringify(DEMO_POINTS_CONFIG), DEMO_POINTS_REWARD],
    );
  }

  // A points shop can ask for a rating after two visits. Set this once.
  await pg.query(
    `update shops
        set google_review_url = coalesce(google_review_url, $2),
            review_after_visits = case when google_review_url is null then 2 else review_after_visits end
      where id = $1 and card_type = 'points'`,
    [shop.id, DEMO_REVIEW_URL],
  );

  let locations = await listLocations(shop.id);
  if (locations.length === 0) {
    await insertLocation(shop.id, input.location);
    locations = await listLocations(shop.id);
  }

  const staff = await listStaff(shop.id);
  const demoPassword = demoLoginPassword();
  if (staff.length === 0 && demoPassword) {
    await insertStaff({
      shopId: shop.id,
      email: DEMO_POINTS_EMAIL,
      name: "Ines Costa",
      role: "owner",
      passwordHash: await hashPassword(demoPassword),
    });
  }
}

/**
 * Phase 7 demo: a second shop with a coupon card. It has its own staff login,
 * so the counter cannot mix the two kinds. The stamp demo stays untouched.
 */
async function seedCouponShop(): Promise<void> {
  const input = demoShopInput();
  let shop = await getShopBySlug(DEMO_COUPON_SLUG);
  if (!shop) {
    shop = await createShop({
      ...input,
      slug: DEMO_COUPON_SLUG,
      name: "Hearth Loaf",
      reward: DEMO_COUPON_OFFER,
      colors: { background: "#2A1A12", foreground: "#F6F0E7", accent: "#E9B872" },
      codeSecret: randomBytes(32).toString("hex"),
    });
  }

  if (shop.card_type !== "coupon" || !shop.card_config.details) {
    const pg = await db();
    await pg.query(
      `update shops
          set card_type = 'coupon',
              card_config = $2::jsonb,
              reward = $3,
              welcome_stamp = false,
              referral_stamps = 0,
              halfway_gift = false,
              birthday_bonus = false,
              winback = false
        where id = $1`,
      [
        shop.id,
        JSON.stringify({ details: DEMO_COUPON_DETAILS, validityDays: 30 }),
        DEMO_COUPON_OFFER,
      ],
    );
  }

  const pg = await db();

  // These gifts add a stamp, and a coupon has no stamp step. Keep them off.
  await pg.query(
    "update shops set halfway_gift = false, birthday_bonus = false, winback = false where id = $1 and card_type = 'coupon'",
    [shop.id],
  );

  // A coupon shop asks for a rating after its one use. The old rule needed
  // two visits, so a coupon could never ask. Set this once, then keep the
  // owner's choice.
  await pg.query(
    `update shops
        set google_review_url = coalesce(google_review_url, $2),
            review_after_visits = case when google_review_url is null then 1 else review_after_visits end
      where id = $1 and card_type = 'coupon'`,
    [shop.id, DEMO_REVIEW_URL],
  );

  let locations = await listLocations(shop.id);
  if (locations.length === 0) {
    await insertLocation(shop.id, input.location);
    locations = await listLocations(shop.id);
  }

  const staff = await listStaff(shop.id);
  const demoPassword = demoLoginPassword();
  if (staff.length === 0 && demoPassword) {
    await insertStaff({
      shopId: shop.id,
      email: DEMO_COUPON_EMAIL,
      name: "Rui Fernandes",
      role: "owner",
      passwordHash: await hashPassword(demoPassword),
    });
  }
}
