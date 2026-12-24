import type { Metadata } from "next";
import Link from "next/link";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { supportEmail } from "@/lib/brand";
import CompanyDetails from "@/components/CompanyDetails";

// Render on each request, so the support address and company details come
// from the running environment, not from the values at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Privacy policy · Kept",
  description:
    "What Kept collects from shops and cardholders, why, how long it is kept, who processes it, and how to ask for a copy or a deletion.",
};

export default function PrivacyPage() {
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
          Privacy
          <br />
          <span>policy.</span>
        </h1>
        <p className="mt-5 text-[13px] text-quiet">Last updated 14 December 2026</p>

        <div className="mt-9 space-y-8 text-[13.5px] leading-relaxed text-quiet">
          <section>
            <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
              Who is responsible
            </h2>
            <p className="mt-2.5">
              A shop decides what its card asks for and which messages it sends. The shop is
              responsible for its own customers&apos; data. Kept stores and processes that data for
              the shop, only to run the card. For a shop&apos;s account details, Kept is responsible.
            </p>
          </section>

          <section>
            <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
              What we collect from shops
            </h2>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-5">
              <li>Your name, account email, a hashed password and whether the email is verified.</li>
              <li>
                Shop details: name, reward, card kind, colours, hours, locations, logo and photos.
              </li>
              <li>
                Billing status, plan, renewal date and a payment-provider customer reference. We do
                not store your full card number.
              </li>
              <li>Technical logs about requests, errors and abuse, kept for a short time.</li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
              What we collect from people who carry a card
            </h2>
            <p className="mt-2.5">When you join a shop&apos;s card, the shop decides what it asks for:</p>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-5">
              <li>Your first name.</li>
              <li>
                A birthday month and day if you give one, for a birthday reward. We also keep a year
                marker so the same gift is not sent twice.
              </li>
              <li>
                Your card activity: visits, stamps, points, rewards, a prepaid balance, a membership,
                a visit pack, offers used, friends invited and a rating you choose to leave.
              </li>
              <li>
                Wallet details: whether you added the card to Apple Wallet or Google Wallet, and the
                device identifiers needed to refresh it.
              </li>
            </ul>
            <p className="mt-2.5">
              You do not make an account and you do not download an app. A shop sees activity on its
              own card. Other shops cannot see it.
            </p>
          </section>

          <section>
            <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
              Why we use it
            </h2>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-5">
              <li>To run the card: add a visit, apply points, give a reward and refresh the pass.</li>
              <li>To show the shop and the customer the card and its history.</li>
              <li>To send the messages the shop asks for, inside its quiet hours and weekly cap.</li>
              <li>To take a payment, send a receipt and handle tax through our payment provider.</li>
              <li>To keep the service safe, stop abuse and fix errors.</li>
            </ul>
            <p className="mt-2.5">
              We do not sell personal data, show ads or use it to train a model. There is no
              advertising tracker in the card.
            </p>
          </section>

          <section>
            <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
              Cookies and local storage
            </h2>
            <p className="mt-2.5">
              A staff login uses one secure session cookie. The public card pages do not set an
              advertising cookie. Your phone&apos;s Wallet app keeps the pass on the phone under the
              phone maker&apos;s own privacy terms.
            </p>
          </section>

          <section>
            <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
              Who processes it
            </h2>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-5">
              <li>Our hosting provider, which runs the app and stores the database.</li>
              <li>Our payment provider, to take a payment, send a receipt and handle tax.</li>
              <li>Our email provider, to send verification, password-reset and staff-invite emails.</li>
              <li>
                Apple and Google, through your phone, to show and refresh the pass. They do not get
                your name from us.
              </li>
              <li>The shop whose card you joined, for its own card activity and feedback.</li>
              <li>Authorities, only when the law requires it.</li>
            </ul>
            <p className="mt-2.5">
              These providers process data under their own contracts and safeguards. Some may
              process data outside the country where you live.
            </p>
          </section>

          <section>
            <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
              How long we keep it
            </h2>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-5">
              <li>
                Card data stays while the shop uses Kept and the card exists. You can delete the card
                from the card page at any time; the card and its activity are then removed.
              </li>
              <li>
                Shop account and billing records stay while the shop uses Kept and for as long as tax
                or accounting law needs after that.
              </li>
              <li>
                Free design requests and their pictures are deleted 90 days after the last contact
                about the request.
              </li>
              <li>Server logs are kept for a short time to fix problems and stop abuse.</li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
              Your choices and rights
            </h2>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-5">
              <li>
                Delete your card from the card page. You can also remove it in Wallet, or ask the
                shop to delete it.
              </li>
              <li>
                Ask for a copy of your data, a correction, or a deletion. Write to the shop or{" "}
                {email ? (
                  <>
                    to{" "}
                    <a
                      href={`mailto:${email}`}
                      className="underline decoration-black/25 underline-offset-4"
                    >
                      {email}
                    </a>
                  </>
                ) : (
                  <>
                    to us through the{" "}
                    <Link href="/support" className="underline decoration-black/25 underline-offset-4">
                      support page
                    </Link>
                  </>
                )}
                . We answer within 30 days.
              </li>
              <li>
                If you think we handled your data badly, you can complain to the data protection
                authority where you live.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
              Security
            </h2>
            <p className="mt-2.5">
              Passwords are hashed, the site uses HTTPS in production, and each shop&apos;s data is
              kept apart. A card&apos;s short code changes every 20 seconds. No system is perfectly
              safe; tell us at once if you think an account or a card was accessed by someone else.
            </p>
          </section>

          <section>
            <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
              Children
            </h2>
            <p className="mt-2.5">
              Kept is a service for shops, not for children. If a shop&apos;s card is used by someone
              under 16, a parent or guardian should agree to it first.
            </p>
          </section>

          <section>
            <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
              Changes and contact
            </h2>
            <p className="mt-2.5">
              If this policy changes in a way that matters, we tell shops by email or in the counter
              before the change starts. Questions?{" "}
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
              . See also the{" "}
              <Link href="/terms" className="underline decoration-black/25 underline-offset-4">
                terms of service
              </Link>
              .
            </p>
          </section>

          <CompanyDetails />
        </div>
      </article>

      <SiteFooter />
    </main>
  );
}
