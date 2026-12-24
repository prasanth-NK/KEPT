import type { Metadata } from "next";
import Link from "next/link";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { supportEmail } from "@/lib/brand";

// Render on each request, so the support address and company details come
// from the running environment, not from the values at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Refunds · Kept",
  description:
    "How refunds work for a Kept shop: the free plan, the 14-day window, cancellation, failed payments and duplicate charges.",
};

const points = [
  {
    title: "The free plan",
    body: "The first 100 visits take no payment, so there is nothing to refund. No card is needed to start.",
  },
  {
    title: "14 days to change your mind",
    body: "If you subscribe and change your mind within 14 days, write to us. If you have not used paid visits in that period, we refund the payment in full.",
  },
  {
    title: "Cancel any time",
    body: "Turn off renewal from Plan and billing. Unlimited runs to the end of the month or year you paid for, and the counter keeps working until then.",
  },
  {
    title: "A failed payment",
    body: "We may retry a failed payment and allow a short grace period. If it still fails, the plan pauses. Nothing is deleted, and the counter opens again when a payment succeeds.",
  },
  {
    title: "A duplicate or a wrong charge",
    body: "Send us the receipt and the shop email. We check the payment with our provider and refund a duplicate or a charge you did not authorise.",
  },
  {
    title: "If we end the service",
    body: "If we stop offering Kept and you did not break the terms, we refund the unused part of your paid period.",
  },
];

export default function RefundsPage() {
  const email = supportEmail();
  return (
    <main className="min-h-screen bg-wall text-shopink">
      <SiteHeader />

      <article className="mx-auto max-w-[860px] px-5 pt-12 pb-10 sm:px-8 sm:pt-16">
        <p className="flex items-center gap-2 font-display text-[15px] text-muted">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-lime" />
          Legal
        </p>
        <h1 className="mt-4 font-display text-[44px] leading-[0.95] font-medium tracking-[-0.055em] sm:text-[64px]">
          Refunds,
          <br />
          <span>without the runaround.</span>
        </h1>
        <p className="mt-5 max-w-[56ch] text-[14px] leading-relaxed text-quiet">
          A short policy, written to be read once. If something is wrong with a payment, write to
          us and a person will fix it.
        </p>
        <p className="mt-3 text-[13px] text-quiet">Last updated 14 December 2026</p>

        <div className="mt-9 grid gap-x-12 sm:grid-cols-2">
          {points.map((point) => (
            <section key={point.title} className="border-t border-shopink/15 py-5">
              <h2 className="font-display text-[18px] font-medium tracking-[-0.01em]">
                {point.title}
              </h2>
              <p className="mt-1.5 max-w-[42ch] text-[15px] leading-[1.55] text-quiet">
                {point.body}
              </p>
            </section>
          ))}
          <section className="border-t border-shopink/15 py-5">
            <h2 className="font-display text-[18px] font-medium tracking-[-0.01em]">Taxes</h2>
            <p className="mt-1.5 max-w-[42ch] text-[15px] leading-[1.55] text-quiet">
              Our payment provider handles sales tax or VAT where it applies. A refund follows the
              tax rules where you are, and the provider returns the tax part with the payment where
              it applies.
            </p>
          </section>
        </div>

        <section className="mt-10 rounded-[50px] border border-lime bg-surface p-6 text-shopink sm:p-8">
          <h2 className="font-display text-[22px] leading-snug tracking-[-0.02em]">How to ask</h2>
          <p className="mt-2 max-w-[56ch] text-[15px] leading-[1.55] text-muted">
            {email ? (
              <>
                Email{" "}
                <a
                  href={`mailto:${email}?subject=Refund%20request`}
                  className="text-shopink underline decoration-lime decoration-2 underline-offset-4"
                >
                  {email}
                </a>
              </>
            ) : (
              <>
                Write to us through the{" "}
                <Link
                  href="/support"
                  className="text-shopink underline decoration-lime decoration-2 underline-offset-4"
                >
                  support page
                </Link>
              </>
            )}{" "}
            with the shop name, the account email and the receipt from our payment provider. We
            answer within 2 working days and aim to complete a refund within 5 working days.
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <Link
              href="/pricing"
              className="rounded-full bg-lime px-4 py-2.5 text-[14.5px] font-medium text-shopink"
            >
              See pricing
            </Link>
            <Link
              href="/terms"
              className="rounded-full border border-shopink/20 bg-surface px-4 py-2.5 text-[14.5px] font-medium text-shopink transition hover:border-shopink/45"
            >
              Terms of service
            </Link>
            <Link
              href="/support"
              className="rounded-full border border-shopink/20 bg-surface px-4 py-2.5 text-[14.5px] font-medium text-shopink transition hover:border-shopink/45"
            >
              Support
            </Link>
          </div>
        </section>

        <p className="mt-6 max-w-[62ch] text-[13.5px] leading-[1.55] text-quiet">
          This policy does not reduce a right that consumer law gives you. If the law where you live
          gives you more, that right applies.
        </p>
      </article>

      <SiteFooter />
    </main>
  );
}
