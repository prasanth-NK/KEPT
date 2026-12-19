import type { CardFace, FaceInput } from "./engine";
import { money, prepaidBonus } from "./wallet";

/** A balance the customer tops up at the counter. */
export function prepaidFace(input: FaceInput): CardFace {
  const balance = Math.max(0, Math.round(input.balanceCents ?? 0));
  const bonus = input.bonusPercent ?? 10;
  return {
    kind: "prepaid",
    label: "Prepaid",
    headline: "Your balance",
    value: money(balance),
    target: "",
    unit: "",
    reward: input.reward || "Top up at the counter",
    toGo: balance > 0 ? "Ready to spend" : "No balance yet",
    ready: false,
    status: balance > 0 ? "Ready" : "Empty",
    actionLabel: "Open card",
    details: "Top up at the counter. The balance never expires.",
    endsMs: 0,
    earned: balance,
    total: Math.max(1, balance),
    used: false,
    dots: false,
    coupon: false,
    balanceCents: balance,
    bonusPercent: bonus,
  };
}
