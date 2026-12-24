import type { Metadata } from "next";
import Link from "next/link";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { supportEmail } from "@/lib/brand";
import { PRICE_TEXT } from "@/lib/billing/plans";
import CompanyDetails from "@/components/CompanyDetails";

// Render on each request, so the support address and company details come
// from the running environment, not from the values at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Terms of service · Kept",
  description:
    "The terms for a Kept shop: the free plan, Unlimited, payments, cancellations, customer data and fair use.",
};

export default function TermsPage() {
  const email = supportEmail();
  return (
    <main className="min-h-screen bg-wall text-shopink">
      <SiteHeader />

      <article className="mx-auto max-w-[820px] px-5 pt-12 pb-10 sm:px-8 sm:pt-16">
        <p className="flex items-center gap-2 font-display text-[15px] text-muted">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-lime" />
          Legal
        </p>
        <h1 className="mt-4 font-display text-[44px] leading-[0.95] font-medium tracking-[-0.055em] sm:text-[64px]">
          Terms of
          <br />
          <span>service.</span>
        </h1>
        <p className="mt-5 text-[13px] text-quiet">Last updated 14 December 2026</p>

        <div className="mt-9 space-y-8 text-[13.5px] leading-relaxed text-quiet">
          <section>
            <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
              1. The agreement
            </h2>
            <p className="mt-2.5">
              These terms are between the shop that opens a Kept account (&quot;you&quot;) and Kept.
              (&quot;we&quot;, &quot;us&quot;). They cover the website, the counter, the wallet cards
              and every message sent through the service. By opening an account, you agree to them.
            </p>
            <p className="mt-2.5">
              Kept makes loyalty cards for independent shops. A customer joins from a QR code, keeps
              the card in Apple Wallet or Google Wallet, and earns the reward you set when staff add
              a visit.
            </p>
          </section>

          <section>
            <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
              2. Your account and your team
            </h2>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-5">
              <li>Give accurate details and keep the account email up to date.</li>
              <li>
                Verify the owner email. We use it for password resets, staff invites and important
                notices about the service.
              </li>
              <li>
                Keep your password private. You are responsible for activity under your login. Tell
                us at once if you think someone else has it.
              </li>
              <li>
                Each person at the counter should have their own login. An owner can invite staff
                from the team page.
              </li>
              <li>You must be allowed to enter a contract for your shop.</li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
              3. The free plan and Unlimited
            </h2>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-5">
              <li>
                Every shop starts with 100 free counter visits. All features are on, no card is
                needed and there is no time limit. A join, a reward or a bonus visit does not use
                the meter.
              </li>
              <li>
                At 100 visits the counter pauses. Every card, stamp, point and reward stays in the
                account. Subscribe to Unlimited and the counter opens again.
              </li>
              <li>
                Unlimited costs ${PRICE_TEXT.month} or ${PRICE_TEXT.year}, in pounds sterling and excluding VAT, as shown on the{" "}
                <Link href="/pricing" className="underline decoration-black/25 underline-offset-4">
                  pricing page
                </Link>
                . The price you confirm at checkout applies to that period.
              </li>
              <li>
                We can change prices for a future period. We tell you before a change applies, and
                you can cancel first.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
              4. Payment, renewal and cancellation
            </h2>
            <p className="mt-2.5">
              Our payment provider takes the payment, sends the receipt and handles sales tax or
              VAT where it applies. We receive the plan status and a customer reference, not your
              full card number.
            </p>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-5">
              <li>Unlimited renews automatically until you cancel.</li>
              <li>
                You can cancel from Plan and billing at any time. The plan runs to the end of the
                period you paid for and does not renew.
              </li>
              <li>
                If a payment fails, we may retry it and allow a short grace period. If it still
                fails, the plan pauses and the counter stops taking new visits. Your data is kept.
              </li>
              <li>
                Refunds follow the{" "}
                <Link href="/refunds" className="underline decoration-black/25 underline-offset-4">
                  refund policy
                </Link>
                .
              </li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
              5. Your content and your customers
            </h2>
            <p className="mt-2.5">
              You own your shop name, logo, photos, colours, reward text and offers. You give us
              permission to store them and show them only to run your card. Do not upload a picture
              you do not have the right to use.
            </p>
            <p className="mt-2.5">
              Your customers are your customers. We keep each shop&apos;s card data separate and use
              it only to run that shop&apos;s card, as described in the{" "}
              <Link href="/privacy" className="underline decoration-black/25 underline-offset-4">
                privacy policy
              </Link>
              . You are responsible for having the right to contact the people who join and for the
              messages you send.
            </p>
          </section>

          <section>
            <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
              6. Messages and consent
            </h2>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-5">
              <li>Message customers only about your own shop and its card.</li>
              <li>
                Respect the quiet hours and the weekly message cap. Do not use the service for spam
                or unlawful content.
              </li>
              <li>
                If the law where you operate needs consent for messages, get it before you send
                them. A customer can delete their card at any time.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
              7. Acceptable use
            </h2>
            <p className="mt-2.5">
              Do not try to break, copy or resell the service. Do not use it to harm another shop or
              customer. Do not upload malicious files or attempt to reach another shop&apos;s data.
              We may suspend an account that puts the service, another shop or a customer at risk.
              Where we can, we tell you first and explain why.
            </p>
          </section>

          <section>
            <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
              8. Availability and changes
            </h2>
            <p className="mt-2.5">
              We work to keep Kept running, but we do not promise that it will never stop.
              Maintenance, a wallet provider change or a problem outside our control can interrupt
              it. We may add, change or remove a feature. If a change materially reduces what you
              paid for, we tell you before it takes effect.
            </p>
          </section>

          <section>
            <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
              9. Ending the agreement
            </h2>
            <p className="mt-2.5">
              You can stop using Kept at any time. We can suspend or end the agreement if you break
              these terms, if payment fails after the grace period, or if the law requires it. If we
              stop offering the service and you did not break these terms, we refund the unused part
              of a paid period. A customer can delete their card from the card page.
            </p>
          </section>

          <section>
            <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
              10. Liability
            </h2>
            <p className="mt-2.5">
              Kept is provided as it is. To the extent the law allows, we are not liable for lost
              profit, lost customers or indirect loss. Our total liability for a claim about the
              service is limited to the amount you paid us in the 12 months before the claim.
              Nothing here limits a right that the law does not allow us to limit, including your
              statutory consumer rights.
            </p>
          </section>

          <section>
            <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
              11. Contact
            </h2>
            <p className="mt-2.5">
              Questions about these terms?{" "}
              {email ? (
                <>
                  Write to{" "}
                  <a
                    href={`mailto:${email}`}
                    className="underline decoration-black/25 underline-offset-4"
                  >
                    {email}
                  </a>
                </>
              ) : (
                <>
                  Write to us through the{" "}
                  <Link href="/support" className="underline decoration-black/25 underline-offset-4">
                    support page
                  </Link>
                </>
              )}
              . We aim to answer within 2 working days.
            </p>
          </section>

          <CompanyDetails />
        </div>
      </article>

      <SiteFooter />
    </main>
  );
}
