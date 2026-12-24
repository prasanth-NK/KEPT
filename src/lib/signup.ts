import { randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "./auth";
import { db } from "./db";
import type { CardColors } from "./pass/types";
import { SIGNUP_KINDS, SIGNUP_KIND_UI, type SignupKind } from "./signup-kinds";
import { findStaffByEmail, getShop, getShopBySlug, type Shop } from "./shops";
import { PREPAID_OFF_MESSAGE, prepaidEnabled } from "./cards/prepaid-switch";

/**
 * A new shop picks one kind. The kind is fixed after this: every card copies
 * it at join, so changing it later would change what old cards mean.
 */
export type SignupInput = {
  shopName: string;
  ownerName: string;
  email: string;
  password: string;
  kind: string;
  reward: string;
};

export type SignupResult = { ok: true; shop: Shop } | { ok: false; error: string };

type KindSetup = {
  colors: CardColors;
  cardConfig: Record<string, unknown>;
  welcomeStamp: boolean;
  referralStamps: number;
  halfwayGift: boolean;
  birthdayBonus: boolean;
  winback: boolean;
  reviewAfterVisits: number;
};

const KIND_SETUP: Record<SignupKind, Omit<KindSetup, "colors">> = {
  stamps: {
    cardConfig: {},
    welcomeStamp: true,
    referralStamps: 1,
    halfwayGift: true,
    birthdayBonus: true,
    winback: true,
    reviewAfterVisits: 5,
  },
  points: {
    cardConfig: { pointsPerVisit: 10, rewardPoints: 60 },
    welcomeStamp: false,
    referralStamps: 0,
    halfwayGift: false,
    birthdayBonus: false,
    winback: true,
    reviewAfterVisits: 2,
  },
  coupon: {
    cardConfig: { details: "Show this coupon at the counter. It works once.", validityDays: 30 },
    welcomeStamp: false,
    referralStamps: 0,
    halfwayGift: false,
    birthdayBonus: false,
    winback: false,
    reviewAfterVisits: 1,
  },
  spin: {
    cardConfig: {
      prizes: [
        { label: "A free treat", weight: 50 },
        { label: "10% off", weight: 30 },
        { label: "A small gift", weight: 20 },
      ],
    },
    welcomeStamp: false,
    referralStamps: 1,
    halfwayGift: false,
    birthdayBonus: false,
    winback: true,
    reviewAfterVisits: 5,
  },
  levels: {
    cardConfig: {
      levels: [
        { name: "Regular", visits: 0, perk: "Thanks for coming back" },
        { name: "Silver", visits: 5, perk: "A free perk with every visit" },
        { name: "Gold", visits: 12, perk: "15% off every visit" },
      ],
    },
    welcomeStamp: false,
    referralStamps: 0,
    halfwayGift: false,
    birthdayBonus: false,
    winback: true,
    reviewAfterVisits: 5,
  },
  prepaid: {
    cardConfig: { bonusPercent: 10 },
    welcomeStamp: false,
    referralStamps: 0,
    halfwayGift: false,
    birthdayBonus: false,
    winback: true,
    reviewAfterVisits: 5,
  },
  membership: {
    cardConfig: { visitsPerPeriod: 2, period: "month", priceCents: 6500 },
    welcomeStamp: false,
    referralStamps: 0,
    halfwayGift: false,
    birthdayBonus: false,
    winback: true,
    reviewAfterVisits: 5,
  },
  pack: {
    cardConfig: { visits: 10, priceCents: 15000, validDays: 180 },
    welcomeStamp: false,
    referralStamps: 0,
    halfwayGift: false,
    birthdayBonus: false,
    winback: true,
    reviewAfterVisits: 5,
  },
};

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** A URL-safe name. Anything without Latin letters becomes "shop". */
export function slugFromName(name: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return base || "shop";
}

async function freeSlug(base: string): Promise<string> {
  if (!(await getShopBySlug(base))) return base;
  for (let n = 2; n < 50; n++) {
    const candidate = `${base}-${n}`;
    if (!(await getShopBySlug(candidate))) return candidate;
  }
  return `${base}-${randomBytes(3).toString("hex")}`;
}

function clean(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/**
 * Make a shop and its owner login together. The shop is not visible to the
 * public until this finishes, and a failed staff insert rolls the shop back.
 */
export async function createShopWithOwner(input: SignupInput): Promise<SignupResult> {
  const shopName = clean(input.shopName);
  const ownerName = clean(input.ownerName);
  const email = clean(input.email).toLowerCase();
  const reward = clean(input.reward);
  const kind = (SIGNUP_KINDS as readonly string[]).includes(input.kind)
    ? (input.kind as SignupKind)
    : null;

  if (shopName.length < 2 || shopName.length > 60) {
    return { ok: false, error: "Shop name must be 2 to 60 characters." };
  }
  if (ownerName.length < 2 || ownerName.length > 60) {
    return { ok: false, error: "Your name must be 2 to 60 characters." };
  }
  if (!EMAIL.test(email)) {
    return { ok: false, error: "Enter a valid email address." };
  }
  if (input.password.length < 8) {
    return { ok: false, error: "Use at least 8 characters for the password." };
  }
  if (input.password.length > 200) {
    return { ok: false, error: "Keep the password under 200 characters." };
  }
  if (!kind) {
    return { ok: false, error: "Pick a card kind for your shop." };
  }
  if (kind === "prepaid" && !prepaidEnabled()) {
    return { ok: false, error: PREPAID_OFF_MESSAGE };
  }
  if (reward.length < 2 || reward.length > 60) {
    return {
      ok: false,
      error:
        kind === "coupon"
          ? "The offer must be 2 to 60 characters."
          : "The reward must be 2 to 60 characters.",
    };
  }
  if (await findStaffByEmail(email)) {
    return { ok: false, error: "That email already has a shop. Sign in instead." };
  }

  const setup = KIND_SETUP[kind];
  const cardConfig: Record<string, unknown> =
    kind === "spin"
      ? {
          prizes: [
            { label: reward, weight: 50 },
            { label: "10% off", weight: 30 },
            { label: "A small gift", weight: 20 },
          ],
        }
      : kind === "levels"
        ? {
            levels: [
              { name: "Regular", visits: 0, perk: "Thanks for coming back" },
              { name: "Silver", visits: 5, perk: "A free perk with every visit" },
              { name: "Gold", visits: 12, perk: reward },
            ],
          }
        : setup.cardConfig;
  const colors = SIGNUP_KIND_UI[kind].colors;
  const passwordHash = await hashPassword(input.password);
  const pg = await db();
  const base = slugFromName(shopName);

  for (let attempt = 0; attempt < 4; attempt++) {
    const slug = await freeSlug(base);
    const id = randomUUID();
    const staffId = randomUUID();
    const now = Date.now();

    try {
      await pg.transaction(async (tx) => {
        await tx.query(
          `insert into shops
             (id, slug, name, reward, stamps_needed, colors, code_secret, created_ms,
              card_type, card_config, welcome_stamp, referral_stamps,
              halfway_gift, birthday_bonus, winback, review_after_visits,
              timezone)
           values ($1, $2, $3, $4, $5, $6::jsonb, $7, $8,
                   $9, $10::jsonb, $11, $12, $13, $14, $15, $16,
                   'Europe/London')`,
          [
            id,
            slug,
            shopName,
            reward,
            kind === "stamps" || kind === "spin" ? 8 : 1,
            JSON.stringify(colors),
            randomBytes(32).toString("hex"),
            now,
            kind,
            JSON.stringify(cardConfig),
            setup.welcomeStamp,
            setup.referralStamps,
            setup.halfwayGift,
            setup.birthdayBonus,
            setup.winback,
            setup.reviewAfterVisits,
          ],
        );

        await tx.query(
          `insert into staff (id, shop_id, email, name, role, password_hash, created_ms)
           values ($1, $2, $3, $4, 'owner', $5, $6)`,
          [staffId, id, email, ownerName, passwordHash, now],
        );
      });

      const shop = await getShop(id);
      if (!shop) throw new Error("The shop was made but could not be read.");
      return { ok: true, shop };
    } catch (error) {
      const message = String(error);
      if (/unique|duplicate/i.test(message) && /email/i.test(message)) {
        return { ok: false, error: "That email already has a shop. Sign in instead." };
      }
      if (/unique|duplicate/i.test(message) && /slug/i.test(message)) continue;
      throw error;
    }
  }

  return { ok: false, error: "Could not make a join link. Try a different shop name." };
}
