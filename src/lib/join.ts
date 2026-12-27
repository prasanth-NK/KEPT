import { randomBytes } from "node:crypto";
import { allowanceFor } from "./billing/allowance";
import { asCardKind } from "./cards/kind";
import {
  levelsFor,
  membershipPlan,
  packPlan,
  prepaidBonus,
  spinPrizes,
} from "./cards/wallet";
import { newCodeSecret, newCodeToken } from "./code";
import { couponConfig } from "./coupon";
import { db } from "./db";
import { insertMarketingConsentEvent, isMarketingOptedIn } from "./marketing-consent";
import type { CardRow, CardState } from "./pass/types";
import { pointsConfig } from "./points";
import { addPendingReferral, findReferrer } from "./referrals";
import { checkCardToken, logEvent, newAuthToken } from "./repo";
import { listLocations, locationsForPass, newMemberCode, normaliseMemberCode, type Shop } from "./shops";
import { emitShopWebhook } from "./webhooks";
import { PREPAID_OFF_MESSAGE, prepaidEnabled } from "./cards/prepaid-switch";

/** Keep letters in any script, plus the marks a name can need. */
export function cleanFirstName(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[^\p{L}\p{M}\s'.-]/gu, "")
    .slice(0, 30);
}

function newSerial(slug: string): string {
  return `${slug}-${randomBytes(6).toString("hex")}`;
}

export const JOIN_SOURCES = ["direct", "poster", "tent", "story", "nfc", "friend", "link"] as const;
export type JoinSource = (typeof JOIN_SOURCES)[number];

/** Anything we do not print ourselves is a direct join. */
export function normaliseJoinSource(value: string | undefined): JoinSource {
  const clean = (value ?? "").trim().toLowerCase();
  return (JOIN_SOURCES as readonly string[]).includes(clean) ? (clean as JoinSource) : "direct";
}

/**
 * A customer joins from a QR poster and types only a first name. The card is
 * ready to add to Wallet at once, with a welcome stamp if the shop gives one.
 */
export async function createJoinCard(
  shop: Shop,
  firstName: string,
  birthday?: { month: number; day: number },
  source: JoinSource = "direct",
  marketingOptIn = false,
): Promise<CardRow> {
  const locations = await listLocations(shop.id);
  const kind = asCardKind(shop.card_type);
  const isCoupon = kind === "coupon";
  const isPoints = kind === "points";
  const isSpin = kind === "spin";
  const isLevels = kind === "levels";
  const isPrepaid = kind === "prepaid";
  const isMembership = kind === "membership";
  const isPack = kind === "pack";
  const coupon = isCoupon ? couponConfig(shop) : null;
  const points = isPoints ? pointsConfig(shop) : null;
  const spin = isSpin ? spinPrizes(shop) : null;
  const levels = isLevels ? levelsFor(shop) : null;
  const prepaid = isPrepaid ? prepaidBonus(shop) : null;
  const membership = isMembership ? membershipPlan(shop) : null;
  const pack = isPack ? packPlan(shop) : null;
  const welcome = kind === "stamps" && shop.welcome_stamp;
  const stamps = welcome ? 1 : 0;
  const stampsNeeded = isCoupon
    ? 1
    : points
      ? points.rewardPoints
      : isLevels
        ? 1_000_000
        : kind === "stamps" || isSpin
          ? shop.stamps_needed
          : 1;

  for (let attempt = 0; attempt < 6; attempt++) {
    const serial = newSerial(shop.slug);
    const memberCode = newMemberCode();
    const now = Date.now();
    const marketingOptInMs = marketingOptIn ? now : null;
    const content: CardState = {
      kind,
      shopName: shop.name,
      shopSlug: shop.slug,
      reward: shop.reward,
      stamps,
      stampsNeeded,
      memberName: firstName,
      memberCode,
      colors: shop.colors,
      locations: locationsForPass(locations, shop.name),
      note: isCoupon
        ? "Your coupon is ready. Show this card at the counter."
        : isPoints
          ? "Your points card is ready. Show this card at the counter."
          : isSpin
            ? "Your spin card is ready. A full card spins the wheel."
            : isLevels
              ? "Your level card is ready. Every visit counts."
              : isPrepaid
                ? "Top up at the counter to start."
                : isMembership
                  ? "Ask the counter to start your membership."
                  : isPack
                    ? "Ask the counter to buy a visit pack."
                    : welcome
                      ? `Welcome to ${shop.name}. Your first stamp is on us.`
                      : `Welcome to ${shop.name}.`,
      ...(coupon
        ? {
            couponTitle: shop.reward,
            couponDetails: coupon.details,
            validUntilMs: now + coupon.validityDays * 86_400_000,
            couponUsedMs: null,
          }
        : {}),
      ...(points
        ? {
            points: 0,
            pointsNeeded: points.rewardPoints,
            pointsPerVisit: points.pointsPerVisit,
          }
        : {}),
      ...(spin ? { spinPrizes: spin, spinPrize: null } : {}),
      ...(levels ? { levels } : {}),
      ...(prepaid !== null ? { balanceCents: 0, bonusPercent: prepaid } : {}),
      ...(membership
        ? {
            membershipName: shop.reward,
            visitsLeft: 0,
            visitsPerPeriod: membership.visitsPerPeriod,
            period: membership.period,
            periodEndMs: 0,
            membershipPriceCents: membership.priceCents,
          }
        : {}),
      ...(pack
        ? {
            packName: shop.reward,
            packVisits: pack.visits,
            packValidDays: pack.validDays,
            packEndMs: 0,
            packPriceCents: pack.priceCents,
          }
        : {}),
    };

    const pg = await db();
    try {
      const outcome = await pg.transaction(async (tx): Promise<{ paused: true } | { card: CardRow | null }> => {
        await tx.query("select id from shops where id = $1 for update", [shop.id]);
        const currentAllowance = await allowanceFor(shop.id, tx);
        if (currentAllowance.paused) return { paused: true };

        const res = await tx.query<CardRow>(
          `insert into cards
             (serial, pass_type, version, auth_token, content, updated_ms, shop_id, member_code, code_secret, code_token, created_ms,
              birthday_month, birthday_day, visits, join_source, card_type, marketing_opt_in_ms)
           values ($1, 'storeCard', 1, $2, $3::jsonb, $4, $5, $6, $7, $8, $4, $9, $10, $11, $12, $13, $14)
           on conflict do nothing
           returning *`,
          [
            serial,
            newAuthToken(),
            JSON.stringify(content),
            now,
            shop.id,
            memberCode,
            newCodeSecret(),
            newCodeToken(),
            birthday?.month ?? null,
            birthday?.day ?? null,
            welcome ? 1 : 0,
            source,
            kind,
            marketingOptInMs,
          ],
        );

        const inserted = res.rows[0];
        if (!inserted) return { card: null };

        if (marketingOptIn) {
          await insertMarketingConsentEvent(tx, {
            shopId: shop.id,
            cardSerial: inserted.serial,
            optedIn: true,
            changedMs: now,
            source: "join_form",
          });
        }
        return { card: inserted };
      });

      if ("paused" in outcome) throw new Error("shop-paused");
      const card = outcome.card;
      if (card) {
        await logEvent("join", `${firstName} joined with card ${memberCode}`, serial);
        return card;
      }
    } catch (error) {
      if (error instanceof Error && error.message === "shop-paused") throw error;
      // A member code is unique inside a shop. Rare, but take a new one.
      if (!/duplicate|unique/i.test(String(error))) throw error;
    }
  }

  throw new Error("Could not create a card with a free member code.");
}

/**
 * When a member who already owns a card in this shop submits the join form
 * again (proven by the card's secret token), return their existing card.
 * Ticking the box turns marketing on; leaving it unticked leaves their
 * earlier choice unchanged.
 */
async function rejoinExistingCard(
  shop: Shop,
  existingCard: { serial: string; token: string },
  marketingOptIn: boolean,
): Promise<CardRow | null> {
  if (!existingCard.serial || !existingCard.token) return null;
  const pg = await db();
  const now = Date.now();
  return pg.transaction(async (tx) => {
    const found = await tx.query<CardRow>(
      "select * from cards where serial = $1 for update",
      [existingCard.serial],
    );
    const card = found.rows[0];
    if (!card || card.shop_id !== shop.id || !checkCardToken(card, existingCard.token)) {
      return null;
    }

    if (marketingOptIn && !isMarketingOptedIn(card)) {
      const updated = await tx.query<CardRow>(
        "update cards set marketing_opt_in_ms = $2 where serial = $1 returning *",
        [card.serial, now],
      );
      await insertMarketingConsentEvent(tx, {
        shopId: shop.id,
        cardSerial: card.serial,
        optedIn: true,
        changedMs: now,
        source: "join_form",
      });
      return updated.rows[0] ?? card;
    }

    return card;
  });
}

export type JoinResult = { ok: true; card: CardRow } | { ok: false; error: string };

/** Validate the join form, make the card, and record a referral if one fits. */
export async function joinShop(input: {
  shop: Shop;
  firstName: string;
  birthMonth?: string;
  birthDay?: string;
  ref?: string;
  src?: string;
  marketingOptIn?: boolean;
  existingCard?: { serial: string; token: string };
}): Promise<JoinResult> {
  const allowance = await allowanceFor(input.shop.id);
  if (allowance.paused) return { ok: false, error: "This shop is not taking new cards right now." };
  if (input.shop.card_type === "prepaid" && !prepaidEnabled()) {
    return { ok: false, error: PREPAID_OFF_MESSAGE };
  }

  const firstName = cleanFirstName(input.firstName);
  if (firstName.length < 1) return { ok: false, error: "Enter your first name." };

  // Birthday is optional, but a month needs a day, and the date must be real.
  const monthText = (input.birthMonth ?? "").trim();
  const dayText = (input.birthDay ?? "").trim();
  let birthday: { month: number; day: number } | undefined;
  if (monthText || dayText) {
    const month = Number(monthText);
    const day = Number(dayText);
    if (!monthText || !dayText) {
      return { ok: false, error: "Pick both the month and the day, or leave both blank." };
    }
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      return { ok: false, error: "Pick a month for your birthday." };
    }
    if (!Number.isInteger(day) || day < 1 || day > 31) {
      return { ok: false, error: "Pick a day for your birthday." };
    }
    const probe = new Date(2024, month - 1, day);
    if (probe.getMonth() !== month - 1 || probe.getDate() !== day) {
      return { ok: false, error: "That day does not exist in that month." };
    }
    birthday = { month, day };
  }

  const marketingOptIn = input.marketingOptIn === true;

  if (input.existingCard) {
    const existing = await rejoinExistingCard(input.shop, input.existingCard, marketingOptIn);
    if (existing) return { ok: true, card: existing };
  }

  const ref = normaliseMemberCode(input.ref ?? "");
  const referralsOpen =
    (input.shop.card_type === "stamps" || input.shop.card_type === "spin") &&
    input.shop.referral_stamps > 0;
  let referrer: CardRow | null = null;
  if (ref && referralsOpen) {
    try {
      referrer = await findReferrer(input.shop.id, ref);
    } catch {
      referrer = null;
    }
  }

  // A real friend link wins over the printed QR. The card remembers where it came from.
  let card: CardRow;
  try {
    card = await createJoinCard(
      input.shop,
      firstName,
      birthday,
      referrer ? "friend" : normaliseJoinSource(input.src),
      marketingOptIn,
    );
  } catch (error) {
    if (error instanceof Error && error.message === "shop-paused") {
      return { ok: false, error: "This shop is not taking new cards right now." };
    }
    throw error;
  }

  if (referralsOpen && ref && referrer && referrer.serial !== card.serial) {
    try {
      await addPendingReferral({
        shop: input.shop,
        referrer,
        referred: card,
        code: ref,
        now: Date.now(),
      });
    } catch {
      // The card works even if the referral could not be recorded.
      await logEvent("referral", `Referral link ${ref} could not be saved`);
    }
  }

  await emitShopWebhook(input.shop, "member.joined", {
    serial: card.serial,
    memberCode: card.member_code ?? card.content.memberCode,
    memberName: card.content.memberName,
    kind: card.card_type,
    source: referrer ? "friend" : normaliseJoinSource(input.src),
  });

  return { ok: true, card };
}
