import Link from "next/link";
import ShopForm from "@/components/ShopForm";
import { requireStaff } from "@/lib/auth";
import {
  levelsFor,
  membershipPlan,
  packPlan,
  prepaidBonus,
  spinPrizes,
} from "@/lib/cards/wallet";
import { couponConfig } from "@/lib/coupon";
import { pointsConfig } from "@/lib/points";
import { ensureSeed } from "@/lib/seed";
import { listLocations } from "@/lib/shops";
import { listWebhookDeliveries } from "@/lib/webhooks";
import CounterPageHeader from "@/components/counter/CounterPageHeader";

export const dynamic = "force-dynamic";

export default async function ShopPage() {
  await ensureSeed();
  const { shop } = await requireStaff();
  const [locations, deliveries] = await Promise.all([
    listLocations(shop.id),
    listWebhookDeliveries(shop.id, 6),
  ]);
  const coupon = couponConfig(shop);
  const points = pointsConfig(shop);
  const prizes = spinPrizes(shop);
  const levels = levelsFor(shop);
  const membership = membershipPlan(shop);
  const pack = packPlan(shop);
  const kind = shop.card_type;

  const intro =
    kind === "coupon"
      ? "The offer, details and colours go into every coupon. A save rebuilds and pushes each pass."
      : kind === "points"
        ? "The points per visit, reward cost and colours go into every card. A save rebuilds and pushes each pass."
        : kind === "spin"
          ? "The prizes, stamps and colours go into every spin card. A save rebuilds and pushes each pass."
          : kind === "levels"
            ? "The levels, perks and colours go into every card. A save rebuilds and pushes each pass."
            : kind === "prepaid"
              ? "The top-up bonus and colours go into every card. A save rebuilds and pushes each pass."
              : kind === "membership"
                ? "The visits, price and colours go into every membership. A save rebuilds and pushes each pass."
                : kind === "pack"
                  ? "The visits, price and colours go into every pack. A save rebuilds and pushes each pass."
                  : "The name, reward and colours go into every card. A save rebuilds and pushes each pass.";

  return (
    <>
      <CounterPageHeader eyebrow="Shop" title="Shop" description={intro}>
        <Link
          href="/counter/design"
          className="rounded-full border border-shopink/15 bg-bg px-4 py-2.5 text-[14px] font-medium text-shopink transition hover:bg-sandstone"
        >
          Change the logo and photo
        </Link>
      </CounterPageHeader>

      <ShopForm
        shop={{
          cardType: kind,
          couponDetails: coupon.details,
          couponValidityDays: coupon.validityDays,
          pointsPerVisit: points.pointsPerVisit,
          rewardPoints: points.rewardPoints,
          spinPrizes: prizes.map((prize) => `${prize.label} | ${prize.weight}`).join("\n"),
          levels: levels.map((level) => `${level.name} | ${level.visits} | ${level.perk}`).join("\n"),
          bonusPercent: prepaidBonus(shop),
          membershipVisits: membership.visitsPerPeriod,
          membershipPeriod: membership.period,
          membershipPrice: (membership.priceCents / 100).toFixed(2),
          packVisits: pack.visits,
          packPrice: (pack.priceCents / 100).toFixed(2),
          packValidDays: pack.validDays,
          name: shop.name,
          reward: shop.reward,
          stampsNeeded: shop.stamps_needed,
          colors: shop.colors,
          welcomeStamp: shop.welcome_stamp,
          quietStart: shop.quiet_start,
          quietEnd: shop.quiet_end,
          messagesPerWeek: shop.messages_per_week,
          timezone: shop.timezone,
          halfwayGift: shop.halfway_gift,
          birthdayBonus: shop.birthday_bonus,
          winback: shop.winback,
          secondVisitBooster: shop.second_visit_booster,
          avgVisitSpend: shop.avg_visit_cents > 0 ? (shop.avg_visit_cents / 100).toFixed(2) : "",
          doubleStamps: shop.double_stamps,
          happyHour: shop.happy_hour,
          webhookUrl: shop.webhook_url ?? "",
          webhookSecret: shop.webhook_secret ?? "",
          googleReviewUrl: shop.google_review_url ?? "",
          reviewAfterVisits: shop.review_after_visits,
          referralStamps: shop.referral_stamps,
        }}
        deliveries={deliveries}
        locations={locations.map((location) => ({
          id: location.id,
          name: location.name,
          latitude: location.latitude,
          longitude: location.longitude,
          radius: location.radius,
        }))}
      />
    </>
  );
}
