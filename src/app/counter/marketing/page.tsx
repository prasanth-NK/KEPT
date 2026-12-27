import { headers } from "next/headers";
import Link from "next/link";
import QRCode from "qrcode";
import CampaignProgress from "@/components/CampaignProgress";
import MessagesForm from "@/components/MessagesForm";
import ShareButton from "@/components/counter/ShareButton";
import { requireStaff } from "@/lib/auth";
import { marketingData } from "@/lib/marketing";
import { audienceLabel } from "@/lib/messages/audience";
import { formatInZone } from "@/lib/messages/quiet";
import { baseUrlFrom } from "@/lib/request";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

function percent(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 100);
}

function shortDate(ms: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone,
  }).format(new Date(ms));
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "K";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

export default async function MarketingPage() {
  await ensureSeed();
  const { shop } = await requireStaff();
  const [data, joinBase] = await Promise.all([
    marketingData(shop),
    Promise.resolve(baseUrlFrom(await headers())),
  ]);
  const reachPct = percent(data.reach.walletCards, data.reach.cards);
  const reachLabel = data.reach.walletCards > 0 && reachPct === 0 ? "<1" : String(reachPct);
  const joinUrl = `${joinBase}/join/${shop.slug}?src=poster`;
  const qr = await QRCode.toString(joinUrl, {
    type: "svg",
    margin: 1,
    width: 240,
    color: { dark: "#111612", light: "#ffffff" },
  });
  const initials = initialsOf(shop.name);
  const cardGoal =
    shop.card_type === "points"
      ? `Collect points for ${shop.reward}`
      : shop.card_type === "coupon"
        ? shop.reward
        : `Collect ${Math.max(1, shop.stamps_needed)} stamps for ${shop.reward}`;

  return (
    <div className="space-y-5">
      <section className="mt-1 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <h1 className="m-0 text-[30px] leading-[1.12] tracking-[-0.03em] text-[var(--kept-ink)] sm:text-[36px]">
            <span className="font-light">Marketing</span>{" "}
            <span className="font-extrabold">messages</span>
          </h1>
          <p className="m-0 mt-1.5 max-w-[66ch] text-[16px] leading-[23px] text-[var(--kept-ink-muted)]">
            Your card is the channel. Send a promotion, see who came back, and grow the number of
            cards connected for background Wallet updates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center justify-between gap-4 rounded-[16px] border border-[var(--kept-border)] bg-[var(--kept-bg)] px-4 py-3 sm:block sm:text-right">
            <div className="text-[13px] font-semibold text-[var(--kept-ink-muted)]">
              Opted in
            </div>
            <div className="text-[22px] font-extrabold tabular-nums text-[var(--kept-ink)] sm:text-[26px]">
              {data.reach.optedInCards} of {data.reach.cards}{" "}
              <span className="text-[15px] font-medium text-[var(--kept-ink-muted)]">
                can get messages
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-4 rounded-[16px] border border-[var(--kept-border)] bg-[var(--kept-bg)] px-4 py-3 sm:block sm:text-right">
            <div className="text-[13px] font-semibold text-[var(--kept-ink-muted)]">
              Wallet reach
            </div>
            <div className="text-[22px] font-extrabold tabular-nums text-[var(--kept-ink)] sm:text-[26px]">
              {data.reach.walletCards} of {data.reach.cards}{" "}
              <span className="text-[15px] font-medium text-[var(--kept-ink-muted)]">
                {data.reach.cards === 1 ? "card" : "cards"}
              </span>
            </div>
          </div>
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[1.25fr_0.75fr]">
        <div className="space-y-4">
          <MessagesForm
            timezone={shop.timezone}
            shopName={shop.name}
            shopMark={initials}
            brandBg={shop.colors.background}
            brandFg={shop.colors.accent}
            totalCards={data.reach.cards}
            heading="Send a promotion"
            buttonLabel="Send promotion"
            showAutomation={false}
            templates
          />
          <p className="m-0 px-1 text-[14px] leading-[21px] text-[var(--kept-ink-muted)]">
            A promotion shows on the back of saved cards.{" "}
            <Link
              href="/counter/offers"
              className="font-semibold text-[var(--kept-ink)] underline underline-offset-4"
            >
              Create an offer
            </Link>{" "}
            to add a discount and track uses at the counter.
          </p>
        </div>

        <div className="space-y-4">
          {data.activePromotion ? (
            <section className="rounded-[22px] border border-[var(--kept-green)] bg-[var(--kept-bg)] p-5 shadow-[var(--kept-shadow-sm)]">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="m-0 text-[18px] font-extrabold text-[var(--kept-ink)]">
                  Send in progress
                </h2>
                <Link
                  href="/counter/messages"
                  className="text-[13px] font-semibold text-[var(--kept-ink-muted)] hover:text-[var(--kept-ink)]"
                >
                  Details →
                </Link>
              </div>
              <div className="mt-3">
                <CampaignProgress key={data.activePromotion.id} initial={data.activePromotion} />
              </div>
            </section>
          ) : null}

          <section className="rounded-[22px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-5 shadow-[var(--kept-shadow-sm)] sm:p-6">
            <h2 className="m-0 text-[18px] font-extrabold text-[var(--kept-ink)]">
              {data.reach.cards === 0 ? "Share your join poster" : "Grow who you can reach"}
            </h2>
            <p className="m-0 mt-1 text-[15px] leading-[22px] text-[var(--kept-ink-muted)]">
              Put the A4 poster by the till so customers can join and save the card to Apple or Google
              Wallet.
            </p>

            <div
              className="my-4 rounded-[12px] px-5 py-5 text-center"
              style={{ backgroundColor: shop.colors.background, color: shop.colors.foreground }}
            >
              <div className="mb-2 flex justify-center">
                <span
                  aria-hidden="true"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-[13px] font-extrabold"
                  style={{ backgroundColor: shop.colors.accent, color: shop.colors.background }}
                >
                  {initials}
                </span>
              </div>
              <div className="text-[19px] font-extrabold">{shop.name}</div>
              <div className="mt-0.5 mb-3.5 text-[14px] opacity-85">{cardGoal}</div>
              <div className="mx-auto inline-block max-w-[144px] rounded-[14px] bg-white p-2.5 text-[var(--kept-ink)] shadow-sm [&_svg]:h-auto [&_svg]:w-full">
                <div dangerouslySetInnerHTML={{ __html: qr }} />
                <div className="mt-1.5 text-[10px] font-bold tracking-[0.14em] text-[var(--kept-ink)]">
                  SCAN TO JOIN
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Link
                href="/counter/poster"
                className="kept-btn kept-btn-primary kept-btn-md flex-1"
              >
                Print poster
              </Link>
              <ShareButton
                url={joinUrl}
                defaultLabel="Copy join link"
                className="kept-btn kept-btn-secondary kept-btn-md flex-1"
              />
            </div>
          </section>

          {data.activeOffer ? (
            <section className="rounded-[22px] border border-[var(--kept-green)] bg-[var(--kept-bg)] p-5 shadow-[var(--kept-shadow-sm)]">
              <div className="flex items-baseline justify-between gap-2">
                <span className="kept-badge kept-badge-success">Live offer</span>
                <span className="text-[13px] text-[var(--kept-ink-muted)]">
                  ends {shortDate(data.activeOffer.endsMs, shop.timezone)}
                </span>
              </div>
              <h2 className="m-0 mt-2 text-[20px] font-extrabold leading-snug text-[var(--kept-ink)]">
                {data.activeOffer.title}
              </h2>
              <p className="m-0 mt-1 text-[14px] text-[var(--kept-ink-muted)]">
                {data.activeOffer.uses} {data.activeOffer.uses === 1 ? "card has" : "cards have"} used
                it.
              </p>
              <Link
                href="/counter/offers"
                className="mt-3 inline-block text-[14px] font-bold text-[var(--kept-ink)] underline underline-offset-4"
              >
                Manage the offer →
              </Link>
            </section>
          ) : null}

          <section className="rounded-[22px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-5 shadow-[var(--kept-shadow-sm)]">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="m-0 text-[18px] font-extrabold text-[var(--kept-ink)]">Last 30 days</h2>
              <Link
                href="/counter/dashboard"
                className="text-[13px] font-semibold text-[var(--kept-ink-muted)] hover:text-[var(--kept-ink)]"
              >
                Full dashboard →
              </Link>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <div>
                <div className="text-[28px] font-extrabold leading-none tabular-nums text-[var(--kept-ink)]">
                  {data.growth.newCards}
                </div>
                <div className="mt-1 text-[12px] text-[var(--kept-ink-muted)]">new cards</div>
              </div>
              <div>
                <div className="text-[28px] font-extrabold leading-none tabular-nums text-[var(--kept-ink)]">
                  {data.growth.visits}
                </div>
                <div className="mt-1 text-[12px] text-[var(--kept-ink-muted)]">visits</div>
              </div>
              <div>
                <div className="text-[28px] font-extrabold leading-none tabular-nums text-[var(--kept-ink)]">
                  {data.growth.returningCustomers}
                </div>
                <div className="mt-1 text-[12px] text-[var(--kept-ink-muted)]">4th visit</div>
              </div>
            </div>
            <p className="m-0 mt-3 border-t border-[var(--kept-border)] pt-3 text-[13px] leading-[19px] text-[var(--kept-ink-muted)]">
              {reachLabel}% connected in Apple Wallet ({data.reach.walletDevices}{" "}
              {data.reach.walletDevices === 1 ? "device" : "devices"}). {data.promotionMessages} cards
              reached · {data.offerUses} offer uses.
            </p>
          </section>
        </div>
      </div>

      <section className="rounded-[22px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-5 shadow-[var(--kept-shadow-sm)] sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="m-0 text-[20px] font-extrabold text-[var(--kept-ink)]">Promotion results</h2>
          <Link
            href="/counter/messages"
            className="text-[14px] font-semibold text-[var(--kept-ink-muted)] hover:text-[var(--kept-ink)]"
          >
            Message history →
          </Link>
        </div>
        <p className="m-0 mt-1 max-w-[70ch] text-[14px] leading-[21px] text-[var(--kept-ink-muted)]">
          “Came back” means a card that got the message had a staff visit within 7 days. “Cards
          updated” means the message was written to the card, not that the phone was woken.
        </p>

        {data.promotions.length === 0 ? (
          <div className="mt-4 rounded-[16px] border border-[var(--kept-border)] bg-[var(--kept-surface)] p-5">
            <p className="m-0 text-[15px] font-bold text-[var(--kept-ink)]">
              No promotion has gone out yet.
            </p>
            <p className="m-0 mt-1 text-[14px] leading-[21px] text-[var(--kept-ink-muted)]">
              Send one above, or create an offer and announce it to everyone.
            </p>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--kept-border)]">
            {data.promotions.map((promotion) => {
              const backPct = percent(promotion.cardsVisited, Math.max(1, promotion.sent));
              const backLabel = promotion.cardsVisited > 0 && backPct === 0 ? "<1" : String(backPct);
              return (
                <li key={promotion.id} className="py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <p className="m-0 max-w-[65ch] text-[15px] font-semibold leading-relaxed text-[var(--kept-ink)]">
                      {promotion.text}
                    </p>
                    <span className="shrink-0 text-[13px] text-[var(--kept-ink-muted)]">
                      {formatInZone(promotion.sentMs, shop.timezone)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[var(--kept-ink-muted)]">
                    <span>{audienceLabel(promotion.audience)}</span>
                    {promotion.offerTitle ? (
                      <span className="kept-badge kept-badge-success">
                        Offer · {promotion.offerTitle}
                      </span>
                    ) : null}
                    {promotion.skipped > 0 ? <span>{promotion.skipped} skipped</span> : null}
                  </div>

                  <dl className="mt-3 grid grid-cols-3 gap-2 rounded-[14px] border border-[var(--kept-border)] bg-[var(--kept-surface)] px-4 py-3">
                    <div>
                      <dt className="text-[12px] font-semibold text-[var(--kept-ink-muted)]">
                        Cards updated
                      </dt>
                      <dd className="m-0 mt-1 text-[18px] font-extrabold tabular-nums text-[var(--kept-ink)]">
                        {promotion.sent}
                        <span className="ml-1 text-[13px] font-normal text-[var(--kept-ink-muted)]">
                          of {promotion.total}
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[12px] font-semibold text-[var(--kept-ink-muted)]">
                        Came back
                      </dt>
                      <dd className="m-0 mt-1 text-[18px] font-extrabold tabular-nums text-[var(--kept-ink)]">
                        {promotion.cardsVisited}
                        <span className="ml-1 text-[13px] font-normal text-[var(--kept-ink-muted)]">
                          {backLabel}%
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[12px] font-semibold text-[var(--kept-ink-muted)]">
                        {promotion.offerId ? "Offer used" : "Visits after"}
                      </dt>
                      <dd className="m-0 mt-1 text-[18px] font-extrabold tabular-nums text-[var(--kept-ink)]">
                        {promotion.offerId ? promotion.offerUses : promotion.visits}
                      </dd>
                    </div>
                  </dl>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
