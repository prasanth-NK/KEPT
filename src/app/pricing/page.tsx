import type { Metadata } from "next";
import Link from "next/link";
import FaqItem from "@/components/FaqItem";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { FREE_VISITS, PRICE_TEXT, VAT_EXAMPLE } from "@/lib/billing/plans";
import { moneyWhole } from "@/lib/money";
import { prepaidEnabled } from "@/lib/cards/prepaid-switch";

// Render on each request, so the support address and company details come
// from the running environment, not from the values at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Prices · Kept",
  description:
    `The first ${FREE_VISITS} visits are free, with every feature and no card. Unlimited is ${PRICE_TEXT.month} or ${PRICE_TEXT.year}.`,
};

const freeIncludes = [
  `${FREE_VISITS} counter visits`,
  prepaidEnabled() ? "All eight card kinds" : "All seven card kinds",
  "Unlimited customers",
  "Apple Wallet and Google Wallet",
  "Messages, reviews and offers",
];

const paidIncludes = [
  "No visit limit",
  "Every feature",
  "Cancel any time",
  "Keep every card you collect",
];

const notes = [
  {
    title: "What counts as a visit",
    body: "One staff visit is one visit on the meter, on every card kind. A join, a reward or a gift stamp does not use it.",
  },
  {
    title: "When the free visits run out",
    body: "The counter pauses at 100. Every card, stamp and reward stays. Subscribe and the counter opens again.",
  },
  {
    title: "Cancel",
    body: "Cancel from Plan and billing. You keep Unlimited until the end of the paid month or year, and it does not renew.",
  },
];

export default function PricingPage() {
  return (
    <>
      <main className="bg-wall text-shopink">
        <SiteHeader active="Pricing" />

        <div className="mx-auto max-w-[1140px] px-5 sm:px-8">
          <section className="pt-12 sm:pt-16">
            <p className="rise flex items-center gap-2 font-display text-[15px] text-muted">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-lime" />
              No card to start
            </p>
            <h1 className="rise rise-1 mt-4 max-w-[18ch] font-display text-[56px] leading-[0.92] font-medium tracking-[-0.06em] [text-wrap:balance] sm:text-[81px] sm:leading-[0.9]">
              {`${FREE_VISITS} visits free. Then `}
              <span className="whitespace-nowrap">{PRICE_TEXT.monthAmount} + VAT</span>{" "}a month.
            </h1>
            <p className="rise rise-2 mt-5 max-w-[52ch] text-[17px] leading-[1.55] text-quiet">
              Every shop starts on the free plan with every feature and no time limit. When the
              free visits are used, Unlimited keeps the counter running.
            </p>
          </section>

          <section className="mt-10 grid gap-4 md:grid-cols-2">
            <article className="flex flex-col rounded-[50px] border border-shopink/10 bg-surface p-6 sm:p-8">
              <h2 className="font-display text-[20px] font-medium">Free</h2>
              <p className="mt-1 text-[14px] text-quiet">For as long as you like</p>

              <p className="mt-6 font-display text-[46px] leading-none font-medium tracking-[-0.04em]">
                {moneyWhole(0)}
              </p>
              <p className="mt-2 text-[15px] leading-[1.5] text-quiet">
                {`The first ${FREE_VISITS} visits. No card needed.`}
              </p>

              <ul className="mt-6 space-y-2.5">
                {freeIncludes.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-[15px] leading-[1.5] text-quiet">
                    <span className="mt-[7px] h-[6px] w-[6px] shrink-0 rounded-full bg-lime" />
                    {item}
                  </li>
                ))}
              </ul>

              <Link
                href="/signup"
                className="press mt-7 rounded-full bg-lime px-4 py-3 text-center text-[15px] font-medium text-shopink transition hover:bg-accent-hover"
              >
                Start free
              </Link>
            </article>

            <article className="flex flex-col rounded-[50px] border border-lime bg-surface p-6 text-shopink sm:p-8">
              <h2 className="font-display text-[20px] font-medium">Unlimited</h2>
              <p className="mt-1 text-[14px] text-muted">No visit limit</p>

              <p className="mt-6 font-display text-[46px] leading-none font-medium tracking-[-0.04em]">
                {PRICE_TEXT.month}
              </p>
              <p className="mt-2 text-[15px] leading-[1.5] text-muted">{`${PRICE_TEXT.year} · save 16%`}</p>

              <ul className="mt-6 space-y-2.5">
                {paidIncludes.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-[15px] leading-[1.5] text-muted">
                    <span className="mt-[7px] h-[6px] w-[6px] shrink-0 rounded-full bg-lime" />
                    {item}
                  </li>
                ))}
              </ul>

              <Link
                href="/counter/plan"
                className="press mt-7 rounded-full bg-lime px-4 py-3 text-center text-[15px] font-medium text-shopink transition hover:bg-accent-hover"
              >
                Go Unlimited
              </Link>
              <p className="mt-3 text-center text-[13.5px] leading-relaxed text-muted">
                New here?{" "}
                <Link href="/signup" className="text-shopink underline decoration-shopink/30 decoration-2 underline-offset-4">
                  Start free
                </Link>
                , then upgrade from Plan and billing.
              </p>
            </article>
          </section>

          <section className="mt-12 grid gap-4 sm:grid-cols-3 sm:gap-5">
            {notes.map((note, idx) => (
              <div key={note.title} className="editorial-card rounded-[28px] border border-shopink/14 bg-sheet p-6">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-muted">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <h2 className="mt-3 font-display text-[19px] font-medium tracking-[-0.02em]">{note.title}</h2>
                <p className="mt-2 text-[14.5px] leading-[1.58] text-quiet">
                  {note.body}
                </p>
              </div>
            ))}
          </section>

          <section className="mt-16 border-t border-shopink/15 pt-12">
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
              Index · Billing
            </span>
            <h2 className="mt-3 max-w-[20ch] font-display text-[32px] leading-[1.0] font-medium tracking-[-0.04em] sm:text-[42px]">
              Questions about money
            </h2>
            <div className="mt-8 grid gap-x-16 lg:grid-cols-2">
              {[
                [
                  "Will my customers need an app?",
                  "No. They open your join link or scan the poster, and the card goes into Apple Wallet or Google Wallet. There is no app and no account.",
                ],
                [
                  "Can I use points or a membership instead of stamps?",
                  prepaidEnabled()
                  ? "Yes. Both plans include all eight kinds: stamps, spin to win, points, levels, a prepaid balance, a membership, a visit pack and a coupon."
                  : "Yes. Both plans include all seven kinds: stamps, spin to win, points, levels, a membership, a visit pack and a coupon.",
                ],
                [
                  "What happens after 100 visits?",
                  "The counter pauses and every card is kept. Subscribe to Unlimited and the counter opens again. You can cancel whenever you like.",
                ],
                [
                  "Can you design the card for me?",
                  "Yes, for free. Send your logo, colours and shop details on the design page. A person builds the card and replies by email, usually within one working day.",
                ],
              ].map(([question, answer]) => (
                <FaqItem key={question} q={question} a={answer} />
              ))}
            </div>
            <p className="mt-8 text-[15px] leading-[1.5] text-quiet">
              Prices are in pounds sterling and exclude VAT. {VAT_EXAMPLE} Cancel any time; the plan runs to the end of the period you
              paid for.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
