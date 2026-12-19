import OfferForm from "@/components/OfferForm";
import OfferUsedForm from "@/components/OfferUsedForm";
import { requireStaff } from "@/lib/auth";
import { shopDate } from "@/lib/messages/quiet";
import { activeOffer, listOffers } from "@/lib/offers";
import { ensureSeed } from "@/lib/seed";
import { endOfferAction } from "./actions";
import CounterPageHeader from "@/components/counter/CounterPageHeader";

export const dynamic = "force-dynamic";

function shortDate(ms: number): string {
  return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function defaultEndDate(now: number, timeZone: string): string {
  const today = shopDate(now, timeZone);
  const next = new Date(Date.UTC(today.year, today.month - 1, today.day + 7));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-${String(next.getUTCDate()).padStart(2, "0")}`;
}

export default async function OffersPage() {
  await ensureSeed();
  const { shop } = await requireStaff();
  const now = Date.now();
  const active = await activeOffer(shop.id, now);
  const offers = await listOffers(shop.id);
  const activeUsed = active ? offers.find((offer) => offer.id === active.id)?.used ?? 0 : 0;

  return (
    <>
      <CounterPageHeader
        eyebrow="Offers"
        title="Offers"
        description="One offer at a time. It shows on the member page, and staff mark it used at the counter."
      />

      {active ? (
        <section className="mt-5 rounded-[24px] border border-lime bg-surface p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-full bg-lime px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-shopink">
              Live
            </span>
            <span className="text-[10.5px] text-muted">Ends {shortDate(active.ends_ms)}</span>
          </div>

          <h2 className="mt-3 font-display text-[22px] leading-snug font-medium tracking-[-0.04em] text-shopink">{active.title}</h2>
          <p className="mt-1 text-[14px] leading-relaxed text-muted">{active.details}</p>
          <p className="mt-2 text-[14px] text-muted">
            {activeUsed} {activeUsed === 1 ? "card has" : "cards have"} used it.
          </p>

          <OfferUsedForm disabled={false} />

          <form action={endOfferAction} className="mt-3">
            <input type="hidden" name="id" value={active.id} />
            <button type="submit" className="text-[14px] text-muted underline decoration-line underline-offset-4 hover:text-paper">
              End this offer now
            </button>
          </form>
        </section>
      ) : null}

      <div className="mt-5">
        <OfferForm defaultEnd={defaultEndDate(now, shop.timezone)} hasActive={Boolean(active)} />
      </div>

      <section className="mt-6">
        <h2 className="font-display text-[18px] font-medium tracking-[-0.03em] text-shopink">Past offers</h2>

        {offers.length === 0 ? (
          <p className="mt-3 text-[14px] text-muted">No offer yet.</p>
        ) : (
          <ul className="mt-3 overflow-hidden rounded-2xl border border-line bg-surface divide-y divide-line/70">
            {offers.map((offer) => {
              const live = offer.ends_ms > now && offer.starts_ms <= now;
              return (
                <li key={offer.id} className="px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[14px] text-paper/90">{offer.title}</span>
                    <span className={`shrink-0 text-[10.5px] ${live ? "text-success" : "text-muted"}`}>
                      {live ? "Live" : "Ended"}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-muted">
                    <span>Until {shortDate(offer.ends_ms)}</span>
                    <span>{offer.used} used</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
