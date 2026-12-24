/**
 * Shared wording and version for the marketing opt-in choice. Every form,
 * card control and consent history row reads from this constant.
 */
export const MARKETING_CONSENT = {
  version: "uk-pilot-1",
  label: (shopName: string) =>
    `Send me offers, news and rating requests from ${shopName}`,
} as const;

export type MarketingConsentSource = "join_form" | "card_page";

/**
 * Single SQL predicate for every audience query, count and report.
 * Empty (null) means marketing is OFF.
 */
export const MARKETING_OPT_IN_SQL = "marketing_opt_in_ms is not null";

export function isMarketingOptedIn(
  card: { marketing_opt_in_ms?: number | string | null } | null | undefined,
): boolean {
  if (!card) return false;
  const raw = card.marketing_opt_in_ms;
  if (raw === null || raw === undefined || raw === "") return false;
  return Number(raw) > 0;
}
