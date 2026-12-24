import type { Shop } from "@/lib/shops";

/** The five wallet kinds that add value, levels or a prize to the card. */

export type SpinPrize = { label: string; weight: number };

export type CardLevel = { name: string; visits: number; perk: string };

export type MembershipPlan = {
  visitsPerPeriod: number;
  period: "month" | "week";
  priceCents: number;
  days: number;
};

export type PackPlan = {
  visits: number;
  priceCents: number;
  validDays: number;
};

const DAY_MS = 86_400_000;

/** Money is stored in minor units (pence) and shown in pounds. */
export { money } from "@/lib/money";

/**
 * Parse a pounds field such as "12.50", "£12.50" or "£1,250" into pence.
 * Returns null for anything that is not a plain amount.
 */
export function centsFromText(value: string): number | null {
  let text = value.trim().replace(/^£\s*/, "");
  // Allow thousands separators only in groups of three, so "1,250" works
  // but "6,5" (a comma used for pence) is refused rather than read as £65.
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d{0,2})?$/.test(text)) text = text.replace(/,/g, "");
  if (!/^\d+(?:\.\d{0,2})?$/.test(text)) return null;
  const cents = Math.round(Number(text) * 100);
  if (!Number.isFinite(cents) || cents < 0 || cents > 500_000) return null;
  return cents;
}

export function daysFor(period: "month" | "week"): number {
  return period === "week" ? 7 : 30;
}

export function spinPrizes(shop: Pick<Shop, "reward" | "card_config">): SpinPrize[] {
  const config = (shop.card_config ?? {}) as { prizes?: unknown };
  if (Array.isArray(config.prizes)) {
    const prizes = config.prizes
      .map((item) => {
        const row = item as Partial<SpinPrize>;
        const label = typeof row.label === "string" ? row.label.trim().slice(0, 40) : "";
        const weight = Number(row.weight);
        if (!label || !Number.isInteger(weight) || weight < 1 || weight > 100) return null;
        return { label, weight };
      })
      .filter((item): item is SpinPrize => item !== null)
      .slice(0, 6);
    if (prizes.length >= 2) return prizes;
  }
  const reward = shop.reward.trim() || "A free treat";
  return [
    { label: reward, weight: 50 },
    { label: "10% off", weight: 30 },
    { label: "A small gift", weight: 20 },
  ];
}

const DEFAULT_LEVELS: CardLevel[] = [
  { name: "Regular", visits: 0, perk: "Thanks for coming back" },
  { name: "Silver", visits: 5, perk: "A free perk with every visit" },
  { name: "Gold", visits: 12, perk: "15% off every visit" },
];

export function levelsFor(shop: Pick<Shop, "card_config" | "reward">): CardLevel[] {
  const config = (shop.card_config ?? {}) as { levels?: unknown };
  if (Array.isArray(config.levels)) {
    const levels = config.levels
      .map((item) => {
        const row = item as Partial<CardLevel>;
        const name = typeof row.name === "string" ? row.name.trim().slice(0, 24) : "";
        const visits = Number(row.visits);
        const perk = typeof row.perk === "string" ? row.perk.trim().slice(0, 60) : "";
        if (!name || !Number.isInteger(visits) || visits < 0 || visits > 10_000) return null;
        return { name, visits, perk: perk || "A thank-you from the shop" };
      })
      .filter((item): item is CardLevel => item !== null)
      .sort((a, b) => a.visits - b.visits)
      .slice(0, 5);
    if (levels.length >= 2 && levels[0].visits === 0) return levels;
  }
  return DEFAULT_LEVELS;
}

export function levelFor(levels: CardLevel[], visits: number): {
  current: CardLevel;
  next: CardLevel | null;
} {
  const safe = Math.max(0, Math.floor(visits));
  const current = levels.filter((level) => level.visits <= safe).at(-1) ?? levels[0];
  const next = levels.find((level) => level.visits > safe) ?? null;
  return { current, next };
}

export function prepaidBonus(shop: Pick<Shop, "card_config">): number {
  const config = (shop.card_config ?? {}) as { bonusPercent?: unknown };
  const bonus = Number(config.bonusPercent);
  return Number.isInteger(bonus) && bonus >= 0 && bonus <= 50 ? bonus : 10;
}

export function membershipPlan(shop: Pick<Shop, "card_config">): MembershipPlan {
  const config = (shop.card_config ?? {}) as {
    visitsPerPeriod?: unknown;
    period?: unknown;
    priceCents?: unknown;
  };
  const visits = Number(config.visitsPerPeriod);
  const price = Number(config.priceCents);
  const period = config.period === "week" ? "week" : "month";
  return {
    visitsPerPeriod:
      Number.isInteger(visits) && visits >= 1 && visits <= 30 ? visits : 2,
    period,
    priceCents: Number.isInteger(price) && price >= 0 && price <= 100_000 ? price : 6500,
    days: daysFor(period),
  };
}

export function packPlan(shop: Pick<Shop, "card_config">): PackPlan {
  const config = (shop.card_config ?? {}) as {
    visits?: unknown;
    priceCents?: unknown;
    validDays?: unknown;
  };
  const visits = Number(config.visits);
  const price = Number(config.priceCents);
  const days = Number(config.validDays);
  return {
    visits: Number.isInteger(visits) && visits >= 2 && visits <= 50 ? visits : 10,
    priceCents: Number.isInteger(price) && price >= 0 && price <= 100_000 ? price : 15000,
    validDays: Number.isInteger(days) && days >= 1 && days <= 365 ? days : 180,
  };
}

/** The end of the current membership or pack window. */
export function periodEnd(now: number, plan: MembershipPlan): number {
  return now + plan.days * DAY_MS;
}

export function formatDay(ms: number): string {
  return new Date(ms).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
