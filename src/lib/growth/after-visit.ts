import type { CardRow } from "@/lib/pass/types";
import { settleFor } from "@/lib/referrals";
import { getCard, logEvent } from "@/lib/repo";
import { maybeAskForReview } from "@/lib/reviews";
import type { Shop } from "@/lib/shops";

/**
 * One place for the work after a stamp: pay referrals, then ask for a rating.
 * The counter builds the pass once, after this returns. Errors are logged and
 * never fail the stamp.
 */
export async function afterVisit(input: {
  shop: Shop;
  card: CardRow;
  baseUrl: string;
  now: number;
}): Promise<CardRow> {
  let current = input.card;

  try {
    current = (await settleFor(input.shop, current.serial, input.baseUrl, input.now)) ?? current;
  } catch (error) {
    await logEvent("growth", `Referral settle failed: ${error instanceof Error ? error.message : "unknown"}`);
  }

  try {
    await maybeAskForReview(input.shop, current, input.baseUrl, input.now);
  } catch (error) {
    await logEvent("growth", `Review ask failed: ${error instanceof Error ? error.message : "unknown"}`);
  }

  return (await getCard(current.serial)) ?? current;
}
