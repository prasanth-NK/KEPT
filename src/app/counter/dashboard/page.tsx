import { headers } from "next/headers";
import Link from "next/link";
import QRCode from "qrcode";
import ShareButton from "@/components/counter/ShareButton";
import SmartPromptBanner from "@/components/counter/SmartPromptBanner";
import { requireStaff } from "@/lib/auth";
import { DASHBOARD_RANGES, shopDashboard } from "@/lib/dashboard";
import { baseUrlFrom } from "@/lib/request";
import { ensureSeed } from "@/lib/seed";
import { listCustomers, type CustomerRow, type Shop } from "@/lib/shops";

export const dynamic = "force-dynamic";

const RANGE_LABELS: Record<number, string> = { 7: "7 days", 30: "30 days", 90: "90 days" };

function dateLabel(ms: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone }).format(new Date(ms));
}

function Metric({
  label,
  value,
  hint,
  tone = "surface",
}: {
  label: string;
  value: number | string;
  hint: string;
  tone?: "surface" | "sandstone";
}) {
  return (
    <div className={`rounded-[24px] p-5 ${tone === "sandstone" ? "bg-sandstone" : "bg-surface"}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-medium uppercase tracking-[0.18em] text-muted">{label}</span>
        {tone === "sandstone" ? <span aria-hidden="true" className="h-2 w-2 rounded-full bg-lime" /> : null}
      </div>
      <div className="mt-2 font-display text-[36px] leading-none font-medium tracking-[-0.05em] tabular-nums text-shopink">
        {value}
      </div>
      <div className="mt-2 text-[11.5px] leading-snug text-muted">{hint}</div>
    </div>
  );
}

/** A small, true copy of the newest card, in the shop's own colours. */
function PassPreview({ shop, latest }: { shop: Shop; latest?: CustomerRow }) {
  const target = Math.max(1, latest?.needed || shop.stamps_needed || 8);
  const stamps = latest?.stamps ?? 0;
  const kind = latest?.kind ?? shop.card_type;
  const label =
    kind === "points"
      ? "Points"
      : kind === "coupon"
        ? "Offer"
        : kind === "prepaid"
          ? "Balance"
          : kind === "membership" || kind === "pack"
            ? "Visits left"
            : kind === "levels"
              ? "Visits"
              : "Stamps";
  const value =
    kind === "points"
      ? `${latest?.points ?? 0}`
      : kind === "coupon"
        ? latest?.couponUsed
          ? "Used"
          : "Ready"
        : kind === "prepaid"
          ? `$${((latest?.balanceCents ?? 0) / 100).toFixed(2)}`
          : kind === "membership" || kind === "pack"
            ? `${latest?.visitsLeft ?? 0}`
            : `${stamps}`;
  const suffix =
    kind === "points" ? ` / ${latest?.pointsNeeded ?? 60}` : kind === "stamps" || kind === "spin" ? ` / ${target}` : "";
  const showDots = (kind === "stamps" || kind === "spin") && target <= 12;
  const filled = Math.min(stamps, target);

  return (
    <section
      className="flex flex-1 flex-col rounded-[22px] p-5"
      style={{ backgroundColor: shop.colors.background, color: shop.colors.foreground }}
      aria-label={`Card preview for ${latest?.memberName ?? shop.name}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[12px] font-semibold">{shop.name}</span>
        <span className="shrink-0 text-[9px] uppercase tracking-[0.18em] opacity-65">{label}</span>
      </div>

      <div className="mt-3 flex items-baseline gap-1">
        <span className="font-display text-[38px] leading-none font-bold tracking-[-0.05em] tabular-nums">
          {value}
        </span>
        {suffix ? <span className="text-[12px] opacity-65">{suffix}</span> : null}
      </div>

      {showDots ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {Array.from({ length: target }).map((_, index) => (
            <span
              key={index}
              className="h-2.5 w-2.5 rounded-full"
              style={
                index < filled
                  ? { backgroundColor: shop.colors.accent }
                  : { border: `1px solid ${shop.colors.foreground}`, opacity: 0.35 }
              }
            />
          ))}
        </div>
      ) : (
        <div
          className="mt-3 h-1.5 overflow-hidden rounded-full"
          style={{ backgroundColor: "rgba(255,255,255,0.15)" }}
        >
          <div
            className="h-full rounded-full"
            style={{
              width: `${Math.min(100, Math.round((kind === "points" ? (latest?.points ?? 0) / (latest?.pointsNeeded ?? 60) : stamps / target) * 100))}%`,
              backgroundColor: shop.colors.accent,
            }}
          />
        </div>
      )}

      {kind === "stamps" || kind === "spin" ? (
        <p className="mt-2 text-[9.5px] font-medium uppercase tracking-[0.14em] opacity-65">
          {Math.max(0, target - stamps)} to go
        </p>
      ) : null}

      <div
        className="mt-auto flex items-end justify-between gap-3 border-t pt-3 text-[10px]"
        style={{ borderColor: "rgba(255,255,255,0.16)" }}
      >
        <div className="min-w-0">
          <div className="uppercase tracking-[0.14em] opacity-60">Reward</div>
          <div className="mt-0.5 truncate text-[11px] font-semibold">{shop.reward}</div>
        </div>
        <div className="shrink-0 text-right">
          <div className="uppercase tracking-[0.14em] opacity-60">Member</div>
          <div className="mt-0.5 text-[11px] font-semibold">{latest?.memberName ?? "No card yet"}</div>
        </div>
      </div>
    </section>
  );
}

const OWNER_ACTIONS = [
  { href: "/counter/messages", title: "Send a message", note: "Reach phones on the back of their card" },
  { href: "/counter/offers", title: "Launch an offer", note: "Run a dated promo and track uses" },
  { href: "/counter/design", title: "Card design", note: "Update your logo, photo & brand colours" },
  { href: "/counter/shop", title: "Shop & rules", note: "Edit reward, stamps, hours & locations" },
  { href: "/counter/customers", title: "Customer list", note: "Search members & check progress" },
  { href: "/counter/reviews", title: "Private reviews", note: "Read customer ratings & comments" },
];

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  await ensureSeed();
  const { shop, staff } = await requireStaff();
  const raw = Number((await searchParams).days ?? 30);
  const [data, customers, joinBase] = await Promise.all([
    shopDashboard(shop, raw),
    listCustomers(shop.id, "", 1),
    Promise.resolve(baseUrlFrom(await headers())),
  ]);
  const latest = customers[0];
  const dayWord = data.days === 1 ? "day" : "days";
  const sourceTotal = Math.max(1, data.newCards);
  const todayVisits = data.buckets[data.buckets.length - 1]?.visits ?? 0;
  const maxBucketVisits = Math.max(1, ...data.buckets.map((bucket) => bucket.visits));
  const peakBucket = data.buckets.reduce(
    (best, bucket) => (bucket.visits > best.visits ? bucket : best),
    data.buckets[0] ?? { key: "", label: "", visits: 0 },
  );
  const avgPerDay = (data.visits / Math.max(1, data.days)).toFixed(1);
  const returningPct =
    data.activeCards > 0 ? Math.round((data.returningCustomers / data.activeCards) * 100) : 0;
  const midpointBucket = data.buckets[Math.floor(data.buckets.length / 2)];
  const joinUrl = `${joinBase}/join/${shop.slug}`;
  const qr = await QRCode.toString(joinUrl, {
    type: "svg",
    margin: 1,
    width: 320,
    color: { dark: "#0d0e0a", light: "#ffffff" },
  });
  const hour =
    Number(
      new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: shop.timezone }).format(
        new Date(data.nowMs),
      ),
    ) % 24;
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const firstName = staff.name.trim().split(/\s+/)[0] || staff.name;
  const latestLine = latest
    ? latest.kind === "stamps" || latest.kind === "spin" || latest.kind === "levels"
      ? latest.stamps === 0
        ? `Newest card: ${latest.memberName} just joined — ready for their first stamp.`
        : `Newest card: ${latest.memberName} is at ${latest.stamps} of ${latest.needed}.`
      : `Newest card: ${latest.memberName} joined recently.`
    : "Share your join QR to get your first regular.";

  return (
    <>
      <h1 className="sr-only">Dashboard</h1>

      <header className="mt-2 rounded-[24px] bg-surface px-6 py-5 text-shopink sm:px-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="flex items-center gap-2 text-[10.5px] font-medium uppercase tracking-[0.2em] text-muted">
                <span aria-hidden="true" className="h-2 w-2 rounded-full bg-lime" />
                Owner overview
              </p>
              <span className="rounded-full bg-bg px-2.5 py-0.5 text-[10.5px] font-medium text-shopink">
                {shop.card_type}
              </span>
            </div>
            <h2 className="mt-2 font-display text-[32px] leading-[1] font-medium tracking-[-0.05em] sm:text-[40px]">
              {greeting}, {firstName}
            </h2>
            <p className="mt-2 text-[13px] text-muted">{latestLine}</p>
          </div>

          <div className="flex flex-col items-start gap-2.5 sm:items-end">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/counter"
                className="press inline-flex min-h-10 items-center rounded-full bg-lime px-4 text-[12.5px] font-semibold text-shopink transition hover:bg-accent-hover"
              >
                Open counter →
              </Link>
              <Link
                href="/counter/poster"
                className="press inline-flex min-h-10 items-center rounded-full border border-shopink/15 bg-bg px-4 text-[12.5px] font-medium text-shopink transition hover:bg-sandstone"
              >
                Print poster
              </Link>
            </div>
            <div className="flex items-center gap-1 rounded-full bg-bg p-1">
              {DASHBOARD_RANGES.map((days) => (
                <Link
                  key={days}
                  href={`/counter/dashboard?days=${days}`}
                  className={`rounded-full px-3 py-1 text-[11.5px] transition ${
                    days === data.days
                      ? "bg-shopink font-medium text-white"
                      : "text-muted hover:text-shopink"
                  }`}
                >
                  {RANGE_LABELS[days]}
                </Link>
              ))}
            </div>
          </div>
        </div>
        <p className="mt-3 border-t border-line/60 pt-2.5 text-[11.5px] text-muted">
          Showing the last {data.days} {dayWord}, since {dateLabel(data.sinceMs, shop.timezone)} · {shop.timezone}
        </p>
      </header>

      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Metric
          label="In today"
          value={todayVisits}
          hint={todayVisits === 1 ? "staff stamp today" : "staff stamps today"}
          tone="sandstone"
        />
        <Metric
          label="Visits"
          value={data.visits}
          hint={`${avgPerDay}/day · ${data.activeCards} active ${data.activeCards === 1 ? "card" : "cards"}`}
        />
        <Metric
          label="New cards"
          value={data.newCards}
          hint={`${data.totalCards} ${data.totalCards === 1 ? "card" : "cards"} in total`}
        />
        <Metric
          label="Rewards"
          value={data.rewards}
          hint="handed over at the counter"
        />
        <Metric
          label="Returning regulars"
          value={data.returningCustomers}
          hint={data.activeCards > 0 ? `${returningPct}% hit 4+ visits` : "4th staff visit in range"}
        />
      </dl>

      <SmartPromptBanner prompts={data.smartPrompts} />

      <section className="mt-4 rounded-[24px] bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h2 className="font-display text-[18px] font-medium tracking-[-0.03em] text-shopink">
              Retention funnel &amp; revenue
            </h2>
            <p className="mt-0.5 text-[12px] text-muted">
              How members convert from joining to repeat regulars
            </p>
          </div>
          {data.avgVisitCents > 0 ? (
            <div className="rounded-full bg-sandstone px-3.5 py-1.5 text-[12px] font-medium text-shopink">
              Est. {data.days}-day value:{" "}
              <span className="font-semibold tabular-nums">
                ${(data.estimatedRevenueCents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>{" "}
              <span className="text-muted">(@ ${(data.avgVisitCents / 100).toFixed(2)}/visit)</span>
            </div>
          ) : (
            <Link
              href="/counter/shop"
              className="rounded-full border border-shopink/15 bg-bg px-3.5 py-1.5 text-[11.5px] font-medium text-shopink transition hover:bg-sandstone"
            >
              Set avg ticket spend to track revenue →
            </Link>
          )}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Joined", value: data.funnel.joined, base: data.funnel.joined, note: "total cards created" },
            { label: "2nd visit", value: data.funnel.secondVisit, base: data.funnel.joined, note: "came back again" },
            { label: "Regulars (4+)", value: data.funnel.regular, base: data.funnel.joined, note: "built the habit" },
            { label: "Rewarded", value: data.funnel.rewarded, base: data.funnel.joined, note: "claimed at least 1 reward" },
          ].map((stage, idx) => {
            const pct = stage.base > 0 ? Math.round((stage.value / stage.base) * 100) : 0;
            return (
              <div key={stage.label} className="rounded-[18px] bg-bg/75 p-4">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                  <span>0{idx + 1} · {stage.label}</span>
                  <span>{pct}%</span>
                </div>
                <div className="mt-2 font-display text-[28px] font-medium leading-none tracking-[-0.04em] tabular-nums text-shopink">
                  {stage.value}
                </div>
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-surface">
                  <div
                    className="h-full rounded-full bg-lime"
                    style={{ width: `${stage.value > 0 ? Math.max(6, pct) : 0}%` }}
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-muted">{stage.note}</p>
              </div>
            );
          })}
        </div>
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <section className="flex flex-col rounded-[24px] bg-surface p-5 sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-[20px] font-medium tracking-[-0.03em] text-shopink">
                Visits a day
              </h2>
              <p className="mt-0.5 text-[12px] text-muted">
                {data.visits} {data.visits === 1 ? "visit" : "visits"} across {data.days} {dayWord} · {avgPerDay}/day avg
              </p>
            </div>
            {peakBucket.visits > 0 ? (
              <span className="rounded-full bg-bg px-3 py-1 text-[11px] font-medium text-shopink">
                Peak: {peakBucket.visits} on {peakBucket.label}
              </span>
            ) : null}
          </div>

          <div
            className={`mt-6 flex min-h-36 flex-1 items-end ${data.days > 30 ? "gap-[2px]" : "gap-1"}`}
            aria-hidden="true"
          >
            {data.buckets.map((bucket, index) => {
              const isToday = index === data.buckets.length - 1;
              const heightPct =
                bucket.visits > 0 ? Math.max(8, Math.round((bucket.visits / maxBucketVisits) * 100)) : 0;
              return (
                <div
                  key={bucket.key}
                  className="group flex h-full flex-1 items-end"
                  title={`${bucket.label}: ${bucket.visits} ${bucket.visits === 1 ? "visit" : "visits"}`}
                >
                  <div
                    className={`w-full rounded-full transition-colors ${
                      bucket.visits > 0
                        ? isToday
                          ? "bg-lime"
                          : "bg-shopink/85 group-hover:bg-shopink"
                        : "bg-line/80"
                    }`}
                    style={{
                      height: bucket.visits > 0 ? `${heightPct}%` : "4px",
                    }}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-2.5 flex justify-between text-[10.5px] text-muted">
            <span>{data.buckets[0]?.label}</span>
            {midpointBucket ? <span>{midpointBucket.label}</span> : null}
            <span className="font-medium text-shopink">Today</span>
          </div>

          <table className="sr-only">
            <caption>Visits a day</caption>
            <thead>
              <tr><th scope="col">Day</th><th scope="col">Visits</th></tr>
            </thead>
            <tbody>
              {data.buckets.map((bucket) => (
                <tr key={bucket.key}><th scope="row">{bucket.label}</th><td>{bucket.visits}</td></tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="flex flex-col rounded-[24px] bg-surface p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-[20px] font-medium tracking-[-0.03em] text-shopink">
              Join sources
            </h2>
            <span className="text-[11px] text-muted">
              {data.newCards} {data.newCards === 1 ? "new card" : "new cards"}
            </span>
          </div>
          <ul className="mt-4 space-y-3">
            {data.sources.map((source) => {
              const pct = Math.round((source.count / sourceTotal) * 100);
              return (
                <li key={source.key}>
                  <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
                    <span className="text-shopink">{source.label}</span>
                    <span className="flex items-baseline gap-2 tabular-nums">
                      {data.newCards > 0 && source.count > 0 ? (
                        <span className="text-[11px] text-muted">{pct}%</span>
                      ) : null}
                      <span className={source.count > 0 ? "font-semibold text-shopink" : "text-muted"}>
                        {source.count}
                      </span>
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-bg">
                    <div
                      className="h-full rounded-full bg-lime"
                      style={{ width: `${source.count > 0 ? Math.max(4, pct) : 0}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-line/60 pt-4 text-[11px]">
            <span className="mr-1 text-muted">Bring people in:</span>
            {[
              { href: "/counter/poster", label: "Poster" },
              { href: "/counter/table-tent", label: "Table tent" },
              { href: "/counter/story", label: "Instagram story" },
            ].map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rounded-full bg-bg px-2.5 py-1 font-medium text-shopink transition hover:bg-lime"
              >
                {link.label}
              </Link>
            ))}
          </div>

          {data.branches.length > 0 ? (
            <div className="mt-4 border-t border-line/60 pt-4">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">
                  Branch check-ins
                </span>
                <span className="text-[11px] text-muted">tagged by till</span>
              </div>
              <ul className="mt-2.5 space-y-1.5">
                {data.branches.map((branch) => (
                  <li key={branch.id} className="flex items-center justify-between text-[12.5px]">
                    <span className="text-shopink">{branch.name}</span>
                    <span className="font-mono font-semibold tabular-nums text-shopink">
                      {branch.visits} {branch.visits === 1 ? "visit" : "visits"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <section className="grid gap-4 rounded-[24px] bg-surface p-5 text-shopink sm:grid-cols-[180px_minmax(0,1fr)] sm:p-6 lg:col-span-7">
          <div className="flex flex-col items-center justify-between gap-3 rounded-[20px] bg-bg p-3.5 text-center">
            <div className="w-full max-w-[144px] overflow-hidden rounded-[14px] bg-surface p-2 [&_svg]:h-auto [&_svg]:w-full">
              <div dangerouslySetInnerHTML={{ __html: qr }} />
            </div>
            <div className="w-full space-y-1.5">
              <div className="text-[11px] font-medium text-shopink">Customer join QR</div>
              <div className="grid grid-cols-1 gap-1.5">
                <ShareButton url={joinUrl} />
                <Link
                  href={`/join/${shop.slug}`}
                  target="_blank"
                  className="inline-flex min-h-9 items-center justify-center rounded-full border border-shopink/12 bg-surface px-3 text-[11.5px] font-medium text-shopink transition hover:bg-sandstone"
                >
                  Open join page ↗
                </Link>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-[18px] font-medium tracking-[-0.03em]">
                Live card preview
              </h2>
              <Link href="/counter/design" className="text-[11.5px] text-muted transition hover:text-shopink">
                Edit look →
              </Link>
            </div>
            <PassPreview shop={shop} latest={latest} />
          </div>
        </section>

        <section className="rounded-[24px] bg-surface p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-[18px] font-medium tracking-[-0.03em] text-shopink">
              Manage your shop
            </h2>
            <span className="text-[11px] text-muted">Quick actions</span>
          </div>
          <div className="mt-3.5 grid gap-2 sm:grid-cols-2">
            {OWNER_ACTIONS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group rounded-[16px] border border-shopink/8 bg-bg/60 p-3 transition hover:border-shopink/25 hover:bg-bg"
              >
                <div className="flex items-center justify-between gap-2 text-[13px] font-medium text-shopink">
                  <span>{item.title}</span>
                  <span aria-hidden="true" className="text-muted transition group-hover:translate-x-0.5 group-hover:text-shopink">
                    →
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-muted">{item.note}</p>
              </Link>
            ))}
          </div>
        </section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="rounded-[24px] bg-surface p-5 sm:p-6">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-[18px] font-medium tracking-[-0.03em]">New cards</h2>
            <Link href="/counter/customers" className="text-[11.5px] font-medium text-muted transition hover:text-shopink">
              See all →
            </Link>
          </div>
          {data.recentJoins.length === 0 ? (
            <p className="mt-3 text-[12.5px] text-muted">No new card in this time.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line/60">
              {data.recentJoins.map((join) => (
                <li key={join.code} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-[13px] font-medium text-shopink">{join.name}</span>
                    <span className="rounded-full bg-bg px-2 py-0.5 font-mono text-[10.5px] text-muted">
                      {join.code}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] text-muted">
                    {join.sourceLabel} · {dateLabel(join.createdMs, shop.timezone)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-[24px] bg-surface p-5 sm:p-6">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-[18px] font-medium tracking-[-0.03em]">Rewards handed over</h2>
            <Link href="/counter/marketing" className="text-[11.5px] font-medium text-muted transition hover:text-shopink">
              Marketing →
            </Link>
          </div>
          {data.recentRewards.length === 0 ? (
            <p className="mt-3 text-[12.5px] text-muted">No reward in this time.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line/60">
              {data.recentRewards.map((reward) => (
                <li key={`${reward.code}-${reward.redeemedMs}`} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-[13px] font-medium text-shopink">{reward.name}</span>
                    <span className="rounded-full bg-bg px-2 py-0.5 font-mono text-[10.5px] text-muted">
                      {reward.code}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] text-muted">
                    {reward.reward} · {dateLabel(reward.redeemedMs, shop.timezone)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
