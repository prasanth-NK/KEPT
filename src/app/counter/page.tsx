import Link from "next/link";
import CounterPanel from "@/components/counter/CounterPanel";
import { requireStaff } from "@/lib/auth";
import { allowanceFor } from "@/lib/billing/allowance";
import { prepaidEnabled } from "@/lib/cards/prepaid-switch";
import { shopDashboard } from "@/lib/dashboard";
import { ensureSeed } from "@/lib/seed";
import { isHappyHourNow, listLocations, recentStamps, shopCards } from "@/lib/shops";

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

  return (
    <>
      <header className="mt-1 flex flex-wrap items-end justify-between gap-4 px-1">
        <div className="min-w-0">
          <h1 className="m-0 text-[32px] font-extrabold leading-[1.08] tracking-[-0.03em] text-[var(--kept-ink)] sm:text-[38px]">
            {title}
          </h1>
          <p className="mt-1.5 m-0 max-w-[54ch] text-[15px] leading-[22px] text-[var(--kept-ink-muted)]">
            Key in the member code and 6-digit code, or scan the QR on their card page.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[var(--kept-border)] bg-[var(--kept-bg)] px-4 text-[14px]">
            <span className="font-semibold text-[var(--kept-ink-muted)]">Today</span>
            <span className="font-bold tabular-nums text-[var(--kept-ink)]">
              · {todayVisits} {todayVisits === 1 ? "visit" : "visits"}
            </span>
          </div>
          <Link href="/counter/customers" className="kept-btn kept-btn-secondary kept-btn-sm">
            Customers ({dash.totalCards})
          </Link>
          <Link href="/counter/poster" className="kept-btn kept-btn-secondary kept-btn-sm">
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
          codeToken: card.codeToken,
        }))}
        stamps={stamps}
        latest={latest}
        shopName={shop.name}
        colors={shop.colors}
      />
    </>
  );
}
