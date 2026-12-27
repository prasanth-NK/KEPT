import Link from "next/link";
import CampaignProgress from "@/components/CampaignProgress";
import MessagesForm from "@/components/MessagesForm";
import CounterPageHeader from "@/components/counter/CounterPageHeader";
import { requireStaff } from "@/lib/auth";
import { marketingData } from "@/lib/marketing";
import { audienceLabel } from "@/lib/messages/audience";
import { formatInZone } from "@/lib/messages/quiet";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

function percent(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 100);
}

function Metric({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <div className="rounded-[24px] bg-surface p-5">
      <div className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted">{label}</div>
      <div className="mt-2 font-display text-[34px] leading-none font-medium tracking-[-0.05em] tabular-nums">
        {value}
      </div>
      <div className="mt-2 text-[11px] leading-snug text-muted">{hint}</div>
    </div>
  );
}

function shortDate(ms: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone,
  }).format(new Date(ms));
}

export default async function MarketingPage() {
  await ensureSeed();
  const { shop } = await requireStaff();
  const data = await marketingData(shop);
  const reachPct = percent(data.reach.walletCards, data.reach.cards);
  const reachLabel = data.reach.walletCards > 0 && reachPct === 0 ? "<1" : String(reachPct);

  return (
    <>
      <CounterPageHeader
        eyebrow="Marketing"
        title="Marketing"
        description="Your card is the channel. Send a promotion, see who came back, and grow the number of cards that can get a background update."
      >
        <Link
          href="/counter/offers"
          className="rounded-full border border-shopink/15 bg-bg px-4 py-2.5 text-[14px] font-medium text-shopink transition hover:bg-sandstone"
        >
          Create an offer
        </Link>
        <Link
          href="/counter/poster"
          className="rounded-full bg-lime px-4 py-2.5 text-[14px] font-medium text-shopink transition hover:bg-accent-hover"
        >
          Get the poster
        </Link>
      </CounterPageHeader>

      <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Metric label="Cards" value={data.reach.cards} hint="total in this shop" />
        <Metric
          label="Opted in"
          value={data.reach.optedInCards}
          hint={`of ${data.reach.cards} can get messages`}
        />
        <Metric
          label="iPhone Wallet"
          value={data.reach.walletCards}
          hint={`${reachLabel}% connected`}
        />
        <Metric
          label="Cards reached"
          value={data.promotionMessages}
          hint="in 30 days by a promotion"
        />
        <Metric
          label="Offer uses"
          value={data.offerUses}
          hint="in 30 days · marked used"
        />
      </dl>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <MessagesForm
            timezone={shop.timezone}
            heading="Send a promotion"
            buttonLabel="Send promotion"
            showAutomation={false}
            templates
          />
          <p className="mt-3 px-2 text-[12.5px] leading-relaxed text-muted">
            A promotion is a message on the card.{" "}
            <Link href="/counter/offers" className="text-shopink underline decoration-line underline-offset-4 hover:decoration-lime">
              Create an offer
            </Link>{" "}
            to add a discount and see how many people use it.
          </p>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-5">
          {data.activePromotion ? (
            <section className="rounded-[24px] border border-lime bg-surface p-5">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-display text-[18px] font-medium tracking-[-0.03em] text-shopink">
                  Send in progress
                </h2>
                <Link
                  href="/counter/messages"
                  className="text-[11px] text-muted transition hover:text-shopink"
                >
                  Details →
                </Link>
              </div>
              <div className="mt-3">
                <CampaignProgress key={data.activePromotion.id} initial={data.activePromotion} />
              </div>
            </section>
          ) : null}

          <section className="rounded-[24px] bg-sandstone p-6 text-shopink">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-[20px] font-medium tracking-[-0.04em]">Wallet reach</h2>
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                iPhone
              </span>
            </div>
            <div className="mt-3 flex items-end gap-1.5">
              <span className="font-display text-[54px] leading-[0.85] font-medium tracking-[-0.06em] tabular-nums">
                {data.reach.walletCards}
              </span>
              <span className="mb-1 text-[14px] text-muted">of {data.reach.cards} cards</span>
            </div>
            <p className="mt-3 text-[13px] leading-relaxed">
              {data.reach.cards === 0
                ? "No card has joined yet. Share the join link to start."
                : `${reachLabel}% of cards are connected. They can get a background update when Apple push is on.`}
            </p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-shopink/10">
              <div
                className="h-full rounded-full bg-lime"
                style={{ width: `${reachPct}%` }}
              />
            </div>
            <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
              Only iPhone Wallet reports a connected device. Without Apple push, the message still
              shows when the customer opens the card. {data.reach.walletDevices}{" "}
              {data.reach.walletDevices === 1 ? "device is" : "devices are"} connected.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                href="/counter/poster"
                className="rounded-full bg-shopink px-3.5 py-2 text-[11.5px] font-medium text-surface transition hover:opacity-90"
              >
                Add more cards
              </Link>
              <Link
                href="/counter/customers"
                className="rounded-full border border-shopink/15 px-3.5 py-2 text-[11.5px] font-medium text-shopink transition hover:bg-bg"
              >
                See who joined
              </Link>
            </div>
          </section>

          <section className="rounded-[24px] bg-surface p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-[18px] font-medium tracking-[-0.03em] text-shopink">
                Last 30 days
              </h2>
              <Link href="/counter/dashboard" className="text-[11px] text-muted transition hover:text-shopink">
                Full dashboard →
              </Link>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <div>
                <div className="font-display text-[26px] leading-none font-medium tabular-nums text-shopink">
                  {data.growth.newCards}
                </div>
                <div className="mt-1 text-[10.5px] leading-tight text-muted">new cards</div>
              </div>
              <div>
                <div className="font-display text-[26px] leading-none font-medium tabular-nums text-shopink">
                  {data.growth.visits}
                </div>
                <div className="mt-1 text-[10.5px] leading-tight text-muted">visits</div>
              </div>
              <div>
                <div className="font-display text-[26px] leading-none font-medium tabular-nums text-shopink">
                  {data.growth.returningCustomers}
                </div>
                <div className="mt-1 text-[10.5px] leading-tight text-muted">4th visit</div>
              </div>
            </div>
          </section>

          {data.activeOffer ? (
            <section className="rounded-[24px] border border-lime bg-surface p-5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="rounded-full bg-lime px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-shopink">
                  Live offer
                </span>
                <span className="text-[10.5px] text-muted">ends {shortDate(data.activeOffer.endsMs, shop.timezone)}</span>
              </div>
              <h2 className="mt-2 font-display text-[20px] leading-snug font-medium tracking-[-0.04em] text-shopink">
                {data.activeOffer.title}
              </h2>
              <p className="mt-1 text-[13px] text-muted">
                {data.activeOffer.uses} {data.activeOffer.uses === 1 ? "card has" : "cards have"} used it.
              </p>
              <Link
                href="/counter/offers"
                className="mt-3 inline-block text-[12px] font-medium text-shopink underline decoration-lime decoration-2 underline-offset-4"
              >
                Manage the offer →
              </Link>
            </section>
          ) : null}
        </div>
      </div>

      <section className="mt-4 rounded-[24px] bg-surface p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-[20px] font-medium tracking-[-0.04em] text-shopink">
            Promotion results
          </h2>
          <Link href="/counter/messages" className="text-[11.5px] text-muted transition hover:text-shopink">
            Message history →
          </Link>
        </div>
        <p className="mt-1 max-w-[70ch] text-[12px] leading-relaxed text-muted">
          “Came back” means a card that got the message had a staff visit within 7 days. “Cards
          updated” means the message was written to the card, not that the phone was woken. A
          visit after a message is a signal, not proof that it caused the visit.
        </p>

        {data.promotions.length === 0 ? (
          <div className="mt-4 rounded-3xl bg-bg p-5">
            <p className="text-[14px] text-paper/90">No promotion has gone out yet.</p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
              Send one above, or create an offer and announce it to everyone.
            </p>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-line/70">
            {data.promotions.map((promotion) => {
              const backPct = percent(promotion.cardsVisited, Math.max(1, promotion.sent));
              const backLabel = promotion.cardsVisited > 0 && backPct === 0 ? "<1" : String(backPct);
              return (
                <li key={promotion.id} className="py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <p className="max-w-[65ch] text-[14px] leading-relaxed text-paper/90">
                      {promotion.text}
                    </p>
                    <span className="shrink-0 text-[10.5px] text-muted">
                      {formatInZone(promotion.sentMs, shop.timezone)}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                    <span>{audienceLabel(promotion.audience)}</span>
                    {promotion.offerTitle ? (
                      <span className="rounded-full bg-lime/15 px-2 py-0.5 text-shopink">
                        Offer · {promotion.offerTitle}
                      </span>
                    ) : null}
                    {promotion.skipped > 0 ? <span>{promotion.skipped} skipped</span> : null}
                  </div>

                  <dl className="mt-3 grid grid-cols-3 gap-2 rounded-2xl bg-bg px-4 py-3">
                    <div>
                      <dt className="text-[9.5px] uppercase tracking-[0.13em] text-muted">Cards updated</dt>
                      <dd className="mt-1 text-[16px] font-medium tabular-nums text-shopink">
                        {promotion.sent}
                        <span className="ml-1 text-[10px] font-normal text-muted">of {promotion.total}</span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[9.5px] uppercase tracking-[0.13em] text-muted">Came back</dt>
                      <dd className="mt-1 text-[16px] font-medium tabular-nums text-shopink">
                        {promotion.cardsVisited}
                        <span className="ml-1 text-[10px] font-normal text-muted">{backLabel}%</span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[9.5px] uppercase tracking-[0.13em] text-muted">
                        {promotion.offerId ? "Offer used" : "Visits after"}
                      </dt>
                      <dd className="mt-1 text-[16px] font-medium tabular-nums text-shopink">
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
    </>
  );
}
