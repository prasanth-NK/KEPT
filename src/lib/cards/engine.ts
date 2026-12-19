import { couponConfig, couponValidUntil } from "@/lib/coupon";
import type { CardRow, CardState } from "@/lib/pass/types";
import { pointsConfig } from "@/lib/points";
import type { Shop } from "@/lib/shops";
import { couponFace } from "./coupon";
import { asCardKind, type CardKind } from "./kind";
import { levelsFace } from "./levels";
import { membershipFace } from "./membership";
import { packFace } from "./pack";
import { pointsFace } from "./points";
import { prepaidFace } from "./prepaid";
import { spinFace } from "./spin";
import { stampFace } from "./stamps";
import {
  levelsFor,
  membershipPlan,
  packPlan,
  prepaidBonus,
  spinPrizes,
} from "./wallet";

/**
 * Everything a card screen shows, in one shape. The counter, the member page,
 * the join pages, the pass and the wallet cards read this. A new kind adds a
 * builder; the screens do not change.
 */
export type CardFace = {
  kind: CardKind;
  /** Short kind name, for example "Stamps" or "Coupon". */
  label: string;
  /** Heading over the value, for example "Your stamps". */
  headline: string;
  /** Main value, for example "3" or "Ready". */
  value: string;
  /** What the value is out of, for example "of 8". Empty when there is no target. */
  target: string;
  /** The unit after the target, for example "stamps". Empty for a coupon. */
  unit: string;
  reward: string;
  toGo: string;
  ready: boolean;
  /** "Ready", "Used", "Expired" or "Collecting". */
  status: string;
  actionLabel: string;
  /** Extra copy, such as the coupon details. Empty for a stamp card. */
  details: string;
  /** End date in ms. 0 when the kind has no end date. */
  endsMs: number;
  earned: number;
  total: number;
  used: boolean;
  /** Draw one dot for each visit. */
  dots: boolean;
  coupon: boolean;
  /** Spin card only. */
  spin?: boolean;
  prize?: string | null;
  /** Levels card only. */
  level?: string;
  nextLevel?: string | null;
  levelProgress?: number;
  /** Prepaid card only. */
  balanceCents?: number;
  bonusPercent?: number;
  /** Membership card only. */
  membershipName?: string;
  visitsLeft?: number;
  visitsPerPeriod?: number;
  /** Pack card only. */
  packName?: string;
  packVisits?: number;
  packProgress?: number;
};

/** The card values a face needs. A card row and a shop preview both fit. */
export type FaceInput = {
  kind: CardKind;
  reward: string;
  stamps: number;
  stampsNeeded: number;
  couponTitle?: string;
  couponDetails?: string;
  validUntilMs?: number;
  couponUsedMs?: number | null;
  points?: number;
  pointsNeeded?: number;
  pointsPerVisit?: number;
  spinPrizes?: { label: string; weight: number }[];
  spinPrize?: string | null;
  levels?: { name: string; visits: number; perk: string }[];
  balanceCents?: number;
  bonusPercent?: number;
  membershipName?: string;
  visitsLeft?: number;
  visitsPerPeriod?: number;
  period?: "month" | "week";
  periodEndMs?: number;
  membershipPriceCents?: number;
  packName?: string;
  packVisits?: number;
  packValidDays?: number;
  packEndMs?: number;
  packPriceCents?: number;
};

type TimedFaceBuilder = (input: FaceInput, now: number) => CardFace;

type FaceBuilder = (input: FaceInput, now: number) => CardFace;

/** Only the kinds that are built. An unknown kind falls back to stamps. */
const BUILDERS: Partial<Record<CardKind, FaceBuilder | TimedFaceBuilder>> = {
  stamps: stampFace,
  coupon: couponFace,
  points: pointsFace,
  spin: spinFace,
  levels: levelsFace,
  prepaid: prepaidFace,
  membership: membershipFace,
  pack: packFace,
};

export function faceFor(input: FaceInput, now = Date.now()): CardFace {
  const kind = asCardKind(input.kind);
  const build = BUILDERS[kind] ?? stampFace;
  return build({ ...input, kind }, now);
}

/** Read the face from a stored card. The card row's kind wins. */
export function faceForCard(card: CardRow, now = Date.now()): CardFace {
  return faceFor({ ...faceFromState(card.content), kind: card.card_type }, now);
}

/** Read the face from pass content. Used by the pass JSON and the strip image. */
export function faceForState(card: CardState, now = Date.now()): CardFace {
  return faceFor(faceFromState(card), now);
}

/** First state of the kind, for the join page preview. */
export function faceForShop(shop: Shop, now = Date.now()): CardFace {
  const kind = asCardKind(shop.card_type);
  if (kind === "coupon") {
    const config = couponConfig(shop);
    return faceFor(
      {
        kind,
        reward: shop.reward,
        stamps: 0,
        stampsNeeded: 1,
        couponDetails: config.details,
        validUntilMs: couponValidUntil(shop, now),
        couponUsedMs: null,
      },
      now,
    );
  }
  if (kind === "points") {
    const config = pointsConfig(shop);
    return faceFor(
      {
        kind,
        reward: shop.reward,
        stamps: 0,
        stampsNeeded: config.rewardPoints,
        points: 0,
        pointsNeeded: config.rewardPoints,
        pointsPerVisit: config.pointsPerVisit,
      },
      now,
    );
  }
  if (kind === "spin") {
    return faceFor(
      {
        kind,
        reward: shop.reward,
        stamps: 0,
        stampsNeeded: shop.stamps_needed,
        spinPrizes: spinPrizes(shop),
        spinPrize: null,
      },
      now,
    );
  }
  if (kind === "levels") {
    return faceFor({ kind, reward: shop.reward, stamps: 0, stampsNeeded: 1, levels: levelsFor(shop) }, now);
  }
  if (kind === "prepaid") {
    return faceFor(
      { kind, reward: shop.reward, stamps: 0, stampsNeeded: 1, balanceCents: 0, bonusPercent: prepaidBonus(shop) },
      now,
    );
  }
  if (kind === "membership") {
    const plan = membershipPlan(shop);
    return faceFor(
      {
        kind,
        reward: shop.reward,
        stamps: 0,
        stampsNeeded: 1,
        membershipName: shop.reward,
        visitsLeft: 0,
        visitsPerPeriod: plan.visitsPerPeriod,
        period: plan.period,
        periodEndMs: 0,
        membershipPriceCents: plan.priceCents,
      },
      now,
    );
  }
  if (kind === "pack") {
    const plan = packPlan(shop);
    return faceFor(
      {
        kind,
        reward: shop.reward,
        stamps: 0,
        stampsNeeded: 1,
        packName: shop.reward,
        packVisits: plan.visits,
        packValidDays: plan.validDays,
        packEndMs: 0,
        packPriceCents: plan.priceCents,
      },
      now,
    );
  }
  return faceFor(
    {
      kind: "stamps",
      reward: shop.reward,
      stamps: shop.welcome_stamp ? 1 : 0,
      stampsNeeded: shop.stamps_needed,
    },
    now,
  );
}

function faceFromState(card: CardState): FaceInput {
  return {
    kind: asCardKind(card.kind),
    reward: card.reward,
    stamps: card.stamps,
    stampsNeeded: card.stampsNeeded,
    couponTitle: card.couponTitle,
    couponDetails: card.couponDetails,
    validUntilMs: card.validUntilMs,
    couponUsedMs: card.couponUsedMs,
    points: card.points,
    pointsNeeded: card.pointsNeeded,
    pointsPerVisit: card.pointsPerVisit,
    spinPrizes: card.spinPrizes,
    spinPrize: card.spinPrize,
    levels: card.levels,
    balanceCents: card.balanceCents,
    bonusPercent: card.bonusPercent,
    membershipName: card.membershipName,
    visitsLeft: card.visitsLeft,
    visitsPerPeriod: card.visitsPerPeriod,
    period: card.period,
    periodEndMs: card.periodEndMs,
    membershipPriceCents: card.membershipPriceCents,
    packName: card.packName,
    packVisits: card.packVisits,
    packValidDays: card.packValidDays,
    packEndMs: card.packEndMs,
    packPriceCents: card.packPriceCents,
  };
}
