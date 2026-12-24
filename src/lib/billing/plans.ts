import { moneyWhole } from "@/lib/money";

/**
 * The free plan and the paid prices. The prices are here so the plan page,
 * the pricing page and checkout can read one source.
 *
 * Prices are in pounds sterling and exclude VAT, which is added on top.
 * The amount charged comes from the Dodo product ids in env, so the two
 * Dodo products must be set to these amounts in GBP, with tax-exclusive pricing.
 */
export const FREE_VISITS = 100;

export const PLANS = {
  month: { amount: 1900, currency: "gbp", short: "Monthly" },
  year: { amount: 19000, currency: "gbp", short: "Yearly" },
} as const;

export type PlanPeriod = keyof typeof PLANS;

/** The price wording, kept in one place: "£19 + VAT a month" and "£190 + VAT a year". */
export const PRICE_TEXT = {
  month: `${moneyWhole(PLANS.month.amount)} + VAT a month`,
  year: `${moneyWhole(PLANS.year.amount)} + VAT a year`,
  /** Just the amounts, for large price displays. */
  monthAmount: moneyWhole(PLANS.month.amount),
  yearAmount: moneyWhole(PLANS.year.amount),
} as const;

/** What the prices come to with 20% VAT added. */
export const VAT_EXAMPLE =
  "At 20% VAT, that comes to £22.80 a month or £228 a year.";
