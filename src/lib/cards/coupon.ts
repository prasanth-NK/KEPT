import { couponFor } from "@/lib/coupon";
import type { CardFace, FaceInput } from "./engine";

/** A coupon is one use, before its end date. */
export function couponFace(input: FaceInput, now: number): CardFace {
  const coupon = couponFor(input, now);
  const status = coupon.used ? "Used" : coupon.expired ? "Expired" : "Ready";
  return {
    kind: "coupon",
    label: "Coupon",
    headline: "Your coupon",
    value: status,
    target: "",
    unit: "",
    reward: coupon.title,
    toGo: coupon.used ? "This coupon was used" : coupon.expired ? "This coupon expired" : "One use only",
    ready: coupon.ready,
    status,
    actionLabel: "Use this coupon",
    details: coupon.details,
    endsMs: coupon.validUntilMs,
    earned: coupon.used ? 1 : 0,
    total: 1,
    used: coupon.used,
    dots: false,
    coupon: true,
  };
}
