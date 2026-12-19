import type { CardFace, FaceInput } from "./engine";
import { formatDay, money } from "./wallet";

/** A set number of visits each month or week, paid at the counter. */
export function membershipFace(input: FaceInput, now: number): CardFace {
  const allowed = Math.max(1, input.visitsPerPeriod ?? 2);
  const end = input.periodEndMs ?? 0;
  const active = end > now;
  const left = active ? Math.max(0, Math.min(input.visitsLeft ?? 0, allowed * 2)) : 0;
  const price = input.membershipPriceCents ?? 0;
  const plan = input.membershipName?.trim() || "Monthly club";
  return {
    kind: "membership",
    label: "Membership",
    headline: "Visits left",
    value: String(left),
    target: `of ${allowed}`,
    unit: "visits",
    reward: plan,
    toGo: active
      ? left > 0
        ? `Renews ${formatDay(end)}`
        : "No visits left. Renew at the counter."
      : "Not active. Start at the counter.",
    ready: false,
    status: active ? (left > 0 ? "Active" : "Used up") : "Not active",
    actionLabel: "Open card",
    details: `${money(price)} a ${input.period ?? "month"}, paid at the counter.`,
    endsMs: active ? end : 0,
    earned: left,
    total: active ? allowed : 0,
    used: false,
    dots: false,
    coupon: false,
    membershipName: plan,
    visitsLeft: left,
    visitsPerPeriod: allowed,
  };
}
