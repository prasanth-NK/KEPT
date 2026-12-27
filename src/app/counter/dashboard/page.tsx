import { headers } from "next/headers";
import Link from "next/link";
import QRCode from "qrcode";
import ShareButton from "@/components/counter/ShareButton";
import SmartPromptBanner from "@/components/counter/SmartPromptBanner";
import { requireStaff } from "@/lib/auth";
import { DASHBOARD_RANGES, shopDashboard } from "@/lib/dashboard";
import { money } from "@/lib/money";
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
}: {
  label: string;
  value: number | string;
  hint: React.ReactNode;
}) {
  return (
    <div className="rounded-[24px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-5 shadow-[var(--kept-shadow-sm)]">
      <dt className="text-[14px] font-bold text-[var(--kept-ink)]">{label}</dt>
      <dd className="m-0 mt-2 text-[42px] font-extrabold leading-none tracking-[-0.04em] tabular-nums text-[var(--kept-ink)] sm:text-[52px]">
        {value}
      </dd>
      <dd className="m-0 mt-2.5 text-[14px] leading-[19px] text-[var(--kept-ink-muted)]">{hint}</dd>
    </div>
  );
}

/** A compact live copy of the newest card in the shop's own colours. */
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
          ? money(latest?.balanceCents ?? 0)
          : kind === "membership" || kind === "pack"
            ? `${latest?.visitsLeft ?? 0}`
            : `${stamps}`;
  const suffix =
    kind === "points" ? ` / ${latest?.pointsNeeded ?? 60}` : kind === "stamps" || kind === "spin" ? ` / ${target}` : "";
  const showDots = (kind === "stamps" || kind === "spin") && target <= 12;
  const filled = Math.min(stamps, target);

  return (
    <section
      className="flex flex-1 flex-col rounded-[20px] p-5"
      style={{ backgroundColor: shop.colors.background, color: shop.colors.foreground }}
      aria-label={`Card preview for ${latest?.memberName ?? shop.name}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[13px] font-bold">{shop.name}</span>
        <span className="shrink-0 text-[11px] font-bold uppercase tracking-[0.12em] opacity-75">
          {label}
        </span>
      </div>

      <div className="mt-3 flex items-baseline gap-1.5">
        <span className="text-[40px] font-extrabold leading-none tracking-[-0.04em] tabular-nums">
          {value}
        </span>
        {suffix ? <span className="text-[14px] font-medium opacity-75">{suffix}</span> : null}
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
                  : { border: `1.5px solid ${shop.colors.foreground}`, opacity: 0.4 }
              }
            />
          ))}
        </div>
      ) : null}

      <div
        className="mt-auto flex items-end justify-between gap-3 border-t pt-3 text-[12px]"
        style={{ borderColor: "rgba(255,255,255,0.18)" }}
      >
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-[0.12em] opacity-70">Reward</div>
          <div className="mt-0.5 truncate font-semibold">{shop.reward}</div>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[10px] font-bold uppercase tracking-[0.12em] opacity-70">Member</div>
          <div className="mt-0.5 font-semibold">{latest?.memberName ?? "No card yet"}</div>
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

type ActivityItem = {
  id: string;
  name: string;
  code: string;
  badge: "New card" | "Reward";
  detail: string;
  ms: number;
};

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
    color: { dark: "#111612", light: "#ffffff" },
  });
  const hour =
    Number(
      new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: shop.timezone }).format(
        new Date(data.nowMs),
      ),
    ) % 24;
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const firstName = staff.name.trim().split(/\s+/)[0] || staff.name;

  const activity: ActivityItem[] = [
    ...data.recentJoins.map((join) => ({
      id: `join-${join.code}-${join.createdMs}`,
      name: join.name,
      code: join.code,
      badge: "New card" as const,
      detail: join.sourceLabel,
      ms: join.createdMs,
    })),
    ...data.recentRewards.map((reward) => ({
      id: `reward-${reward.code}-${reward.redeemedMs}`,
      name: reward.name,
      code: reward.code,
      badge: "Reward" as const,
      detail: reward.reward,
      ms: reward.redeemedMs,
    })),
  ]
    .sort((a, b) => b.ms - a.ms)
    .slice(0, 6);

  const topSource = [...data.sources].sort((a, b) => b.count - a.count)[0];
  const fallbackSuggestion =
    data.newCards > 0 && topSource && topSource.count > 0
      ? `${topSource.count} of your ${data.newCards} new ${data.newCards === 1 ? "card" : "cards"} came from ${topSource.label}. Share or print the poster to bring in more.`
      : "Put the A4 poster QR by the till so customers can scan, join, and collect their first stamp.";

  return (
    <div className="space-y-4">
      <section className="mt-1 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <h1 className="m-0 text-[34px] leading-[1.06] tracking-[-0.035em] text-[var(--kept-ink)] sm:text-[44px]">
            <span className="font-light">{greeting},</span>{" "}
            <span className="font-extrabold">{firstName}</span>
          </h1>
          <p className="m-0 mt-2 text-[15px] leading-[22px] text-[var(--kept-ink-muted)]">
            Last {data.days} {dayWord}, since {dateLabel(data.sinceMs, shop.timezone)} · {shop.timezone}
          </p>
        </div>

        <nav
          aria-label="Dashboard timeframe"
          className="inline-flex w-full gap-1 rounded-full border border-[var(--kept-border)] bg-[var(--kept-bg)] p-1 sm:w-auto"
        >
          {DASHBOARD_RANGES.map((days) => (
            <Link
              key={days}
              href={`/counter/dashboard?days=${days}`}
              className={`inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full px-4 text-[15px] font-bold transition sm:flex-initial ${
                days === data.days
                  ? "bg-[var(--kept-ink)] text-white"
                  : "text-[var(--kept-ink-muted)] hover:text-[var(--kept-ink)]"
              }`}
            >
              {RANGE_LABELS[days]}
            </Link>
          ))}
        </nav>
      </section>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Metric
          label="Visits"
          value={data.visits}
          hint={
            <>
              <strong className="font-bold text-[var(--kept-ink)]">{todayVisits} today</strong> ·{" "}
              {avgPerDay} a day
            </>
          }
        />
        <Metric
          label="New cards"
          value={data.newCards}
          hint={`${data.totalCards} ${data.totalCards === 1 ? "card" : "cards"} in total`}
        />
        <Metric label="Rewards" value={data.rewards} hint="Handed over at the counter" />
        <Metric
          label="Returning regulars"
          value={data.returningCustomers}
          hint={data.activeCards > 0 ? `${returningPct}% of active cards, 4+ visits` : "4+ staff visits"}
        />
      </dl>

      {data.smartPrompts.length > 0 ? (
        <SmartPromptBanner prompts={data.smartPrompts} />
      ) : (
        <section className="flex flex-col justify-between gap-4 rounded-[20px] border border-[#cfe9bf] bg-[var(--kept-green-soft)] px-5 py-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3.5">
            <span
              aria-hidden="true"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--kept-green)] text-[var(--kept-ink)]"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7" />
                <path d="M12 15V3m-4 4 4-4 4 4" />
              </svg>
            </span>
            <div>
              <div className="text-[13px] font-bold text-[#1F5A12]">Suggested next step</div>
              <div className="mt-0.5 text-[17px] font-bold leading-[24px] text-[var(--kept-ink)]">
                {fallbackSuggestion}
              </div>
            </div>
          </div>
          <Link
            href="/counter/poster"
            className="inline-flex min-h-[46px] shrink-0 items-center justify-center self-start rounded-full bg-[var(--kept-ink)] px-5 text-[15px] font-bold text-white transition hover:opacity-90 sm:self-auto"
          >
            Open poster
          </Link>
        </section>
      )}

      <div className="grid items-stretch gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section className="flex flex-col rounded-[24px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-5 shadow-[var(--kept-shadow-sm)] sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="m-0 text-[22px] font-extrabold tracking-[-0.02em] text-[var(--kept-ink)]">
                Visits a day
              </h2>
              <p className="m-0 mt-1 text-[15px] leading-[21px] text-[var(--kept-ink-muted)]">
                {data.visits} {data.visits === 1 ? "visit" : "visits"} in {data.days} {dayWord} · {avgPerDay} a day on average
              </p>
            </div>
            {peakBucket.visits > 0 ? (
              <span className="kept-badge kept-badge-neutral">
                Busiest: {peakBucket.visits} on {peakBucket.label}
              </span>
            ) : null}
          </div>

          <div
            className={`mt-6 flex ${data.visits > 0 ? "min-h-[168px]" : "min-h-[84px]"} flex-1 items-end ${data.days > 30 ? "gap-[2px]" : "gap-1.5"}`}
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
                          ? "bg-[var(--kept-green)] shadow-[inset_0_0_0_1.5px_var(--kept-ink)]"
                          : "bg-[var(--kept-ink)] group-hover:bg-[var(--kept-ink-2)]"
                        : "bg-[var(--kept-border)]"
                    }`}
                    style={{
                      height: bucket.visits > 0 ? `${heightPct}%` : "4px",
                    }}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-2.5 flex justify-between text-[13px] text-[var(--kept-ink-muted)]">
            <span>{data.buckets[0]?.label}</span>
            {midpointBucket ? <span>{midpointBucket.label}</span> : null}
            <span className="font-bold text-[var(--kept-ink)]">Today</span>
          </div>

          <table className="sr-only">
            <caption>Visits a day</caption>
            <thead>
              <tr>
                <th scope="col">Day</th>
                <th scope="col">Visits</th>
              </tr>
            </thead>
            <tbody>
              {data.buckets.map((bucket) => (
                <tr key={bucket.key}>
                  <th scope="row">{bucket.label}</th>
                  <td>{bucket.visits}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="flex flex-col rounded-[24px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-5 shadow-[var(--kept-shadow-sm)] sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="m-0 text-[22px] font-extrabold tracking-[-0.02em] text-[var(--kept-ink)]">
              Recent activity
            </h2>
            <Link
              href="/counter/customers"
              className="inline-flex min-h-[40px] items-center text-[15px] font-bold text-[var(--kept-ink)] underline underline-offset-4"
            >
              All customers →
            </Link>
          </div>

          {activity.length === 0 ? (
            <div className="mt-4 flex flex-1 flex-col justify-between rounded-[16px] border border-[var(--kept-border)] bg-[var(--kept-surface)] p-4">
              <p className="m-0 text-[15px] leading-[22px] text-[var(--kept-ink-muted)]">
                No new cards or rewards in the last {data.days} {dayWord} yet.
              </p>
              <Link href="/counter/poster" className="mt-3 text-[14px] font-bold text-[var(--kept-ink)] underline">
                Share join poster →
              </Link>
            </div>
          ) : (
            <ul className="mt-2 divide-y divide-[var(--kept-border)]">
              {activity.map((item) => (
                <li key={item.id} className="py-3">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2.5">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-[16px] font-bold text-[var(--kept-ink)]">
                        {item.name}
                      </span>
                      <span className="shrink-0 rounded-full border border-[var(--kept-border-strong)] px-2 py-0.5 font-mono text-[12px] font-semibold text-[var(--kept-ink)]">
                        {item.code}
                      </span>
                    </span>
                    <span
                      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[12px] font-bold whitespace-nowrap ${
                        item.badge === "Reward"
                          ? "border-[#cfe9bf] bg-[var(--kept-green-soft)] text-[#1F5A12]"
                          : "border-[var(--kept-border-strong)] bg-[var(--kept-surface)] text-[var(--kept-ink)]"
                      }`}
                    >
                      {item.badge}
                    </span>
                  </div>
                  <div className="mt-1 flex justify-between text-[14px] text-[var(--kept-ink-muted)]">
                    <span className="truncate pr-2">{item.detail}</span>
                    <span className="shrink-0">{dateLabel(item.ms, shop.timezone)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="overflow-hidden rounded-[20px] border border-[var(--kept-border)] bg-[var(--kept-bg)] shadow-[var(--kept-shadow-sm)] lg:grid lg:grid-cols-2 lg:divide-x lg:divide-[var(--kept-border)]">
        <details className="group border-b border-[var(--kept-border)] lg:border-b-0">
          <summary className="flex min-h-[60px] cursor-pointer list-none items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-[var(--kept-surface)] [&::-webkit-details-marker]:hidden">
            <div>
              <div className="text-[16px] font-bold text-[var(--kept-ink)]">
                See where customers join
              </div>
              <div className="mt-0.5 text-[14px] text-[var(--kept-ink-muted)]">
                Join sources for {data.newCards} new {data.newCards === 1 ? "card" : "cards"}
              </div>
            </div>
            <span
              aria-hidden="true"
              className="inline-flex text-[var(--kept-ink-muted)] transition-transform group-open:rotate-180"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </span>
          </summary>

          <div className="border-t border-[var(--kept-border)] px-5 py-5">
            <ul className="space-y-3">
              {data.sources.map((source) => {
                const pct = Math.round((source.count / sourceTotal) * 100);
                return (
                  <li key={source.key}>
                    <div className="flex items-baseline justify-between gap-3 text-[14px]">
                      <span className="font-semibold text-[var(--kept-ink)]">{source.label}</span>
                      <span className="flex items-baseline gap-2 tabular-nums">
                        {data.newCards > 0 && source.count > 0 ? (
                          <span className="text-[13px] text-[var(--kept-ink-muted)]">{pct}%</span>
                        ) : null}
                        <span className="font-bold text-[var(--kept-ink)]">{source.count}</span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--kept-surface)]">
                      <div
                        className="h-full rounded-full bg-[var(--kept-green)]"
                        style={{ width: `${source.count > 0 ? Math.max(4, pct) : 0}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>

            {data.branches.length > 0 ? (
              <div className="mt-5 border-t border-[var(--kept-border)] pt-4">
                <div className="text-[13px] font-bold text-[var(--kept-ink)]">Branch check-ins</div>
                <ul className="mt-2 space-y-1.5">
                  {data.branches.map((branch) => (
                    <li key={branch.id} className="flex items-center justify-between text-[14px]">
                      <span className="text-[var(--kept-ink)]">{branch.name}</span>
                      <span className="font-mono font-bold tabular-nums text-[var(--kept-ink)]">
                        {branch.visits} {branch.visits === 1 ? "visit" : "visits"}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[var(--kept-border)] pt-4">
              <span className="mr-1 text-[13px] font-semibold text-[var(--kept-ink-muted)]">
                Bring people in:
              </span>
              {[
                { href: "/counter/poster", label: "Poster" },
                { href: "/counter/table-tent", label: "Table tent" },
                { href: "/counter/story", label: "Instagram story" },
              ].map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="inline-flex min-h-[38px] items-center rounded-full border border-[var(--kept-border)] bg-[var(--kept-surface)] px-3.5 text-[13px] font-bold text-[var(--kept-ink)] transition hover:bg-[var(--kept-green-soft)]"
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </div>
        </details>

        <details className="group">
          <summary className="flex min-h-[60px] cursor-pointer list-none items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-[var(--kept-surface)] [&::-webkit-details-marker]:hidden">
            <div>
              <div className="text-[16px] font-bold text-[var(--kept-ink)]">
                See joining to regulars
              </div>
              <div className="mt-0.5 text-[14px] text-[var(--kept-ink-muted)]">
                {data.funnel.joined} joined · {data.funnel.secondVisit} came back · {data.funnel.regular} regulars · {data.funnel.rewarded} rewarded
              </div>
            </div>
            <span
              aria-hidden="true"
              className="inline-flex text-[var(--kept-ink-muted)] transition-transform group-open:rotate-180"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </span>
          </summary>

          <div className="space-y-5 border-t border-[var(--kept-border)] px-5 py-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[14px] font-bold text-[var(--kept-ink)]">
                Retention funnel &amp; revenue
              </div>
              {data.avgVisitCents > 0 ? (
                <span className="kept-badge kept-badge-success">
                  Est. {data.days}-day value: {money(data.estimatedRevenueCents)} (@{" "}
                  {money(data.avgVisitCents)}/visit)
                </span>
              ) : (
                <Link
                  href="/counter/shop"
                  className="text-[13px] font-bold text-[var(--kept-ink)] underline"
                >
                  Set avg ticket spend →
                </Link>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                { label: "Joined", value: data.funnel.joined, base: data.funnel.joined },
                { label: "2nd visit", value: data.funnel.secondVisit, base: data.funnel.joined },
                { label: "Regulars (4+)", value: data.funnel.regular, base: data.funnel.joined },
                { label: "Rewarded", value: data.funnel.rewarded, base: data.funnel.joined },
              ].map((stage, idx) => {
                const pct = stage.base > 0 ? Math.round((stage.value / stage.base) * 100) : 0;
                return (
                  <div
                    key={stage.label}
                    className="rounded-[14px] border border-[var(--kept-border)] bg-[var(--kept-surface)] p-3"
                  >
                    <div className="flex items-center justify-between font-mono text-[11px] text-[var(--kept-ink-muted)]">
                      <span>0{idx + 1}</span>
                      <span>{pct}%</span>
                    </div>
                    <div className="mt-1 text-[22px] font-extrabold tabular-nums text-[var(--kept-ink)]">
                      {stage.value}
                    </div>
                    <div className="mt-0.5 text-[12px] font-semibold text-[var(--kept-ink-muted)]">
                      {stage.label}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid gap-3 sm:grid-cols-[150px_minmax(0,1fr)]">
              <div className="flex flex-col items-center gap-2 rounded-[16px] border border-[var(--kept-border)] bg-[var(--kept-surface)] p-3 text-center">
                <div className="w-full max-w-[116px] rounded-[12px] bg-white p-2 text-[var(--kept-ink)] shadow-sm [&_svg]:h-auto [&_svg]:w-full">
                  <div dangerouslySetInnerHTML={{ __html: qr }} />
                </div>
                <ShareButton
                  url={joinUrl}
                  defaultLabel="Share join link"
                  className="kept-btn kept-btn-secondary kept-btn-sm w-full"
                />
              </div>

              <div className="flex flex-col gap-2">
                <PassPreview shop={shop} latest={latest} />
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {OWNER_ACTIONS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="rounded-[14px] border border-[var(--kept-border)] bg-[var(--kept-surface)] p-3 transition hover:border-[var(--kept-border-strong)]"
                >
                  <div className="flex items-center justify-between text-[14px] font-bold text-[var(--kept-ink)]">
                    <span>{item.title}</span>
                    <span aria-hidden="true">→</span>
                  </div>
                  <p className="m-0 mt-0.5 text-[12px] text-[var(--kept-ink-muted)]">{item.note}</p>
                </Link>
              ))}
            </div>
          </div>
        </details>
      </section>
    </div>
  );
}
