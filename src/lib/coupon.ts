import type { Shop } from "@/lib/shops";

const DAY_MS = 86_400_000;

export type CouponConfig = {
  details: string;
  validityDays: number;
};

export type CouponView = {
  title: string;
  details: string;
  validUntilMs: number;
  usedMs: number | null;
  used: boolean;
  expired: boolean;
  /** True when the coupon can be used now. */
  ready: boolean;
};

/** Read the coupon settings from the shop JSON, with safe defaults. */
export function couponConfig(shop: Pick<Shop, "card_config">): CouponConfig {
  const config = (shop.card_config ?? {}) as Partial<CouponConfig>;
  return {
    details:
      typeof config.details === "string" && config.details.trim()
        ? config.details.trim()
        : "Show this card at the counter. The coupon works once.",
    validityDays:
      Number.isInteger(config.validityDays) && Number(config.validityDays) > 0
        ? Math.min(365, Number(config.validityDays))
        : 30,
  };
}

export function couponValidUntil(shop: Pick<Shop, "card_config">, now: number): number {
  return now + couponConfig(shop).validityDays * DAY_MS;
}

/** The coupon fields a card needs. A CardState and a FaceInput both fit. */
export type CouponState = {
  reward: string;
  couponTitle?: string;
  couponDetails?: string;
  validUntilMs?: number;
  couponUsedMs?: number | null;
};

export function couponFor(card: CouponState, now: number): CouponView {
  const validUntilMs = typeof card.validUntilMs === "number" ? card.validUntilMs : 0;
  const usedMs = typeof card.couponUsedMs === "number" ? card.couponUsedMs : null;
  const expired = validUntilMs > 0 && validUntilMs <= now;
  return {
    title: card.couponTitle ?? card.reward,
    details: card.couponDetails ?? "Show this card at the counter. The coupon works once.",
    validUntilMs,
    usedMs,
    used: usedMs !== null,
    expired,
    ready: usedMs === null && !expired,
  };
}
