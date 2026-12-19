import { spinPrizes } from "./wallet";
import type { CardFace, FaceInput } from "./engine";

/** A stamp card that ends in a weighted prize wheel. */
export function spinFace(input: FaceInput): CardFace {
  const total = Math.max(1, input.stampsNeeded);
  const earned = Math.max(0, Math.min(input.stamps, total));
  const remaining = total - earned;
  const full = remaining === 0;
  const prize = input.spinPrize ?? "";
  const list = input.spinPrizes?.length
    ? input.spinPrizes
    : spinPrizes({ reward: input.reward, card_config: {} });
  const prizes = list.map((item) => item.label).join(", ");
  return {
    kind: "spin",
    label: "Spin to win",
    headline: "Your stamps",
    value: String(earned),
    target: `of ${total}`,
    unit: total === 1 ? "stamp" : "stamps",
    reward: input.reward,
    toGo: prize
      ? `Prize: ${prize}`
      : full
        ? "Spin the wheel on your card"
        : `${remaining} to go`,
    ready: full,
    status: prize ? "Prize won" : full ? "Spin ready" : "Collecting",
    actionLabel: "Add a stamp",
    details: full
      ? prize
        ? "Show this prize at the counter."
        : "Open your card and spin the wheel."
      : `Prizes: ${prizes}`,
    endsMs: 0,
    earned,
    total,
    used: false,
    dots: true,
    coupon: false,
    spin: true,
    prize: prize || null,
  };
}
