/**
 * The free plan and the paid prices. Slice 8.2.1 uses the free limit only;
 * the prices are here so the plan page and checkout can read one source.
 */
export const FREE_VISITS = 100;

export const PLANS = {
  month: { amount: 2900, currency: "usd", label: "$29 a month", short: "Monthly" },
  year: { amount: 29000, currency: "usd", label: "$290 a year, save 16%", short: "Yearly" },
} as const;

export type PlanPeriod = keyof typeof PLANS;
