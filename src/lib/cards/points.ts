import type { CardFace, FaceInput } from "./engine";

/** A points card. One visit adds the shop's points; a reward costs the target. */
export function pointsFace(input: FaceInput): CardFace {
  const total = Math.max(1, input.pointsNeeded ?? input.stampsNeeded);
  const earned = Math.max(0, input.points ?? 0);
  const perVisit = Math.max(1, input.pointsPerVisit ?? 10);
  const ready = earned >= total;
  return {
    kind: "points",
    label: "Points",
    headline: "Your points",
    value: String(earned),
    target: `of ${total}`,
    unit: "points",
    reward: input.reward,
    toGo: ready ? "Reward ready" : `${total - earned} points to go`,
    ready,
    status: ready ? "Ready" : "Collecting",
    actionLabel: `Add ${perVisit} points`,
    details: `${perVisit} points for each visit.`,
    endsMs: 0,
    earned,
    total,
    used: false,
    dots: false,
    coupon: false,
  };
}
