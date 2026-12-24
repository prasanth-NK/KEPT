import Link from "next/link";
import CounterPanel from "@/components/counter/CounterPanel";
import { requireStaff } from "@/lib/auth";
import { allowanceFor } from "@/lib/billing/allowance";
import { shopDashboard } from "@/lib/dashboard";
import { ensureSeed } from "@/lib/seed";
import { isHappyHourNow, listLocations, recentStamps, shopCards } from "@/lib/shops";
import { prepaidEnabled } from "@/lib/cards/prepaid-switch";

export const dynamic = "force-dynamic";

export default async function CounterPage() {
  await ensureSeed();
  const { shop, staff } = await requireStaff();
  const [allowance, cards, stamps, dash, locations] = await Promise.all([
    allowanceFor(shop.id),
    shopCards(shop.id, 12),
    recentStamps(shop.id, 8),
    shopDashboard(shop, 7),
    listLocations(shop.id),
  ]);
  const scheduledHappyHour = isHappyHourNow(shop.happy_hour, shop.timezone);
  const todayVisits = dash.buckets[dash.buckets.length - 1]?.visits ?? 0;
  const kind = shop.card_type;
  const title =
    kind === "coupon"
      ? "Use a coupon"
      : kind === "points"
        ? "Add points"
        : kind === "levels"
          ? "Add a visit"
          : kind === "prepaid"
            ? "Prepaid card"
            : kind === "membership"
              ? "Membership check-in"
              : kind === "pack"
                ? "Use a visit"
                : "Add a stamp";
  const latest =
    kind === "coupon" ? "Latest uses" : kind === "points" ? "Latest visits" : "Latest stamps";
  const isProd = process.env.NODE_ENV === "production";

  return (
    <>
      <header className="mt-2 flex flex-wrap items-end justify-between gap-4 rounded-[24px] bg-surface px-5 py-4 sm:px-7 sm:py-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <p className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.22em] text-muted">
              <span aria-hidden="true" className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-lime opacity-60 motion-safe:animate-ping" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-lime" />
              </span>
              Counter
            </p>
            <span className="rounded-full bg-bg px-2.5 py-0.5 text-[10.5px] font-medium text-shopink">
              {kind}
            </span>
          </div>
          <h1 className="mt-1.5 font-display text-[32px] leading-[0.98] font-medium tracking-[-0.05em] sm:text-[42px]">
            {title}
          </h1>
          <p className="mt-1.5 max-w-[54ch] text-[13px] leading-relaxed text-muted">
            Key in the member code and 6-digit code, or scan the QR on their card page.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-[16px] bg-bg px-3.5 py-2 text-right">
            <div className="text-[9.5px] uppercase tracking-[0.16em] text-muted">Today</div>
            <div className="mt-0.5 font-display text-[20px] leading-none font-semibold tabular-nums text-shopink">
              {todayVisits} {todayVisits === 1 ? "visit" : "visits"}
            </div>
          </div>
          <Link
            href="/counter/customers"
            className="inline-flex min-h-10 items-center rounded-full border border-shopink/12 bg-bg px-3.5 text-[12px] font-medium text-shopink transition hover:bg-sandstone"
          >
            Customers ({dash.totalCards})
          </Link>
          <Link
            href="/counter/poster"
            className="inline-flex min-h-10 items-center rounded-full border border-shopink/12 bg-bg px-3.5 text-[12px] font-medium text-shopink transition hover:bg-sandstone"
          >
            Poster QR
          </Link>
        </div>
      </header>

      <CounterPanel
        paused={allowance.paused}
        prepaidEnabled={prepaidEnabled()}
        kind={kind}
        initialDoubleStamps={shop.double_stamps}
        scheduledHappyHour={scheduledHappyHour}
        locations={locations.map((loc) => ({ id: loc.id, name: loc.name }))}
        canManage={staff.role === "owner" || staff.role === "manager"}
        cards={cards.map((card) => ({
          serial: card.serial,
          memberCode: card.memberCode,
          memberName: card.memberName,
          codeToken: isProd ? null : card.codeToken,
        }))}
        stamps={stamps}
        latest={latest}
        shopName={shop.name}
        colors={shop.colors}
      />
    </>
  );
}
