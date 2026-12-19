import type { CardFace, FaceInput } from "./engine";
import { formatDay, money } from "./wallet";

/** A pack of visits sold upfront, with an end date. */
export function packFace(input: FaceInput, now: number): CardFace {
  const total = Math.max(1, input.packVisits ?? 10);
  const end = input.packEndMs ?? 0;
  const active = end > now;
  const left = active ? Math.max(0, Math.min(input.visitsLeft ?? 0, total)) : 0;
  const name = input.packName?.trim() || "Visit pack";
  const price = input.packPriceCents ?? 0;
  return {
    kind: "pack",
    label: "Visit pack",
    headline: "Visits left",
    value: String(left),
    target: `of ${total}`,
    unit: "visits",
    reward: name,
    toGo: active
      ? left > 0
        ? `Valid until ${formatDay(end)}`
        : "No visits left. Sell a new pack."
      : "Not active. Sell a pack at the counter.",
    ready: false,
    status: active ? (left > 0 ? "Active" : "Used up") : "Not active",
    actionLabel: "Open card",
    details: `${money(price)} · valid ${input.packValidDays ?? 180} days.`,
    endsMs: active ? end : 0,
    earned: left,
    total,
    used: false,
    dots: false,
    coupon: false,
    packName: name,
    visitsLeft: left,
    packVisits: total,
    packProgress: left / total,
  };
}
