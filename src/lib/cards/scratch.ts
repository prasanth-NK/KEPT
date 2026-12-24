import type { CardRow } from "@/lib/pass/types";

/** The scratch card appears once a member has this many visits. */
export const SCRATCH_MIN_VISITS = 2;

type ScratchCard = Pick<CardRow, "visits" | "scratch_revealed_ms" | "card_type" | "content">;

/**
 * One rule for the card page and the scratch route: the scratch card is shown,
 * and can be claimed, only after two visits and only once per card.
 */
export function canScratch(card: Pick<ScratchCard, "visits" | "scratch_revealed_ms">): boolean {
  return card.visits >= SCRATCH_MIN_VISITS && !card.scratch_revealed_ms;
}

/** A scratch adds one stamp on stamp and spin cards that are not full yet. */
export function scratchGivesBonus(card: Pick<ScratchCard, "card_type" | "content">): boolean {
  if (card.card_type !== "stamps" && card.card_type !== "spin") return false;
  const total = Math.max(1, card.content.stampsNeeded);
  const earned = Math.max(0, Math.min(card.content.stamps, total));
  return earned < total;
}
