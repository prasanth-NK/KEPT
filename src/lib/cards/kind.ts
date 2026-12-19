/** Every card kind the product plans to support. Phase 7 fills them in. */
export const CARD_KINDS = [
  "stamps",
  "spin",
  "points",
  "levels",
  "prepaid",
  "membership",
  "pack",
  "coupon",
] as const;

export type CardKind = (typeof CARD_KINDS)[number];

/** Unknown or old rows are stamp cards. */
export function asCardKind(value: string | null | undefined): CardKind {
  return (CARD_KINDS as readonly string[]).includes(value ?? "") ? (value as CardKind) : "stamps";
}
