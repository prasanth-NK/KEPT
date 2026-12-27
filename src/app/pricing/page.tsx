import type { Metadata } from "next";
import PricingPlansToggle from "@/components/PricingPlansToggle";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { FREE_VISITS, PRICE_TEXT, VAT_EXAMPLE } from "@/lib/billing/plans";
import { brand } from "@/lib/brand";
import { prepaidEnabled } from "@/lib/cards/prepaid-switch";

// Render on each request so the support address and company details come
// from the running environment rather than values at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Prices · ${brand.displayName}`,
  description: `The first ${FREE_VISITS} visits are free, with every feature and no card. Unlimited is ${PRICE_TEXT.month} or ${PRICE_TEXT.year}.`,
};

const notes = [
  {
    title: "What counts as a visit",
    body: "One staff visit is one visit on the meter, on every card type. A join, a reward or a gift stamp does not use it.",
  },
  {
    title: "When 100 visits run out",
    body: "The counter pauses at 100. Every card, stamp and reward stays. Subscribe and the counter opens again.",
  },
  {
    title: "Cancel any time",
    body: "Cancel from Plan & billing. You keep Unlimited until the end of your paid month or year, and it does not renew.",
  },
];

export default function PricingPage() {
  const prepaid = prepaidEnabled();
  const cardKindsLabel = prepaid ? "All 8 card types" : "All 7 card types";

  return (
    <div className="min-h-screen bg-[var(--kept-bg)] text-[var(--kept-ink)]">
      <SiteHeader active="Pricing" />

      <main className="mx-auto max-w-[var(--kept-max-width)] px-5 pt-12 pb-16 sm:px-8 sm:pt-14">
        <div className="mx-auto max-w-[680px] text-center">
          <p className="m-0 text-[14px] font-semibold text-[var(--kept-ink-muted)]">
            Simple UK pricing · No card to start
          </p>
          <h1 className="mt-3 text-[40px] leading-[1.06] tracking-[-0.035em] sm:text-[52px] sm:leading-[56px]">
            <span className="font-extrabold">{FREE_VISITS} visits free.</span>
            <br />
            <span className="font-light">Then {PRICE_TEXT.month}.</span>
          </h1>
          <p className="mt-4 text-[17px] leading-[25px] text-[var(--kept-ink-muted)]">
            Every shop starts free with {prepaid ? "all eight card types" : "all seven card types"} and
            no time limit. Upgrade to Unlimited when you need more visits.
          </p>
        </div>

        <PricingPlansToggle prepaid={prepaid} cardKindsLabel={cardKindsLabel} />

        <section className="mx-auto mt-9 grid max-w-[980px] gap-5 md:grid-cols-3">
          {notes.map((note) => (
            <div
              key={note.title}
              className="rounded-[20px] border border-[var(--kept-border)] bg-[var(--kept-surface)] p-6"
            >
              <h2 className="m-0 text-[17px] font-bold tracking-[-0.02em] text-[var(--kept-ink)]">
                {note.title}
              </h2>
              <p className="mt-2 m-0 text-[14.5px] leading-[21px] text-[var(--kept-ink-muted)]">
                {note.body}
              </p>
            </div>
          ))}
        </section>

        <p className="mt-8 text-center text-[14.5px] text-[var(--kept-ink-muted)]">
          Prices are in pounds sterling and exclude VAT. {VAT_EXAMPLE} Cancel any time; the plan
          runs to the end of the period you paid for.
        </p>
      </main>

      <SiteFooter />
    </div>
  );
}
