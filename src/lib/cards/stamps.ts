import type { CardFace, FaceInput } from "./engine";

/** The stamp card face. It must match the copy from Phase 1 to 6. */
export function stampFace(input: FaceInput): CardFace {
  const total = Math.max(1, input.stampsNeeded);
  const earned = Math.max(0, Math.min(input.stamps, total));
  const remaining = total - earned;
  const ready = remaining === 0;
  return {
    kind: "stamps",
    label: "Stamps",
    headline: "Your stamps",
    value: String(earned),
    target: `of ${total}`,
    unit: total === 1 ? "stamp" : "stamps",
    reward: input.reward,
    toGo: ready ? "Reward ready" : `${remaining} to go`,
    ready,
    status: ready ? "Ready" : "Collecting",
    actionLabel: "Add a stamp",
    details: "",
    endsMs: 0,
    earned,
    total,
    used: false,
    dots: true,
    coupon: false,
  };
}
