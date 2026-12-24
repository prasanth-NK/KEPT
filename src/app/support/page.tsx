import type { Metadata } from "next";
import Link from "next/link";
import FaqItem from "@/components/FaqItem";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { supportEmail } from "@/lib/brand";
import { PRICE_TEXT } from "@/lib/billing/plans";
import { prepaidEnabled } from "@/lib/cards/prepaid-switch";

// Render on each request, so the support address and company details come
// from the running environment, not from the values at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Support · Kept",
  description:
    "Answers to the questions shop owners ask before they print the poster: apps, Android, the free design service, card kinds, stamping, messages, data and price.",
};

const faqs = [
  {
    q: "Do my customers need to download an app?",
    a: "No. They open your join link or scan the poster, and the card goes into Apple Wallet or Google Wallet. There is no app and no account to create.",
  },
  {
    q: "Does it work on Android phones?",
    a: "Yes. The card is built for both wallets. An iPhone customer uses Apple Wallet, an Android customer uses Google Wallet, and a stamp reaches the same card.",
  },
  {
    q: "Can you design the card for me?",
    a: "Yes, for free. Send your logo, colours and shop details on the design page. A person builds the card and replies by email, usually within one working day.",
  },
  {
    q: "Can I use points or a membership instead of stamps?",
    a: (prepaidEnabled()
      ? "Yes. You can pick stamps, spin to win, points, levels, a prepaid balance, a membership, a visit pack or a coupon."
      : "Yes. You can pick stamps, spin to win, points, levels, a membership, a visit pack or a coupon.") + " One kind per shop, fixed after the first customer joins.",
  },
  {
    q: "How does stamping work at the counter?",
    a: "Staff scan the card QR with the counter camera, or type the member code and the short code on the phone. A visit is recorded once, and a card can earn one visit every three hours.",
  },
  {
    q: "What messages will my customers see?",
    a: "A short note on the card with each visit. You can also send an offer, a win-back message or a birthday reward, inside the quiet hours you set.",
  },
  {
    q: "What happens to my customers' data?",
    a: "Each shop's cards stay separate and are used only to run that shop's card. A customer can delete their card from the card page. The privacy page has the detail.",
  },
  {
    q: "How much does it cost?",
    a: `The first 100 counter visits are free, with every feature. After that, Unlimited is ${PRICE_TEXT.month} or ${PRICE_TEXT.year}. Cancel from the plan page whenever you like.`,
  },
];

export default function SupportPage() {
  const email = supportEmail();
  return (
    <main className="min-h-screen bg-wall text-shopink">
      <SiteHeader active="Questions" />

      <section className="mx-auto max-w-[900px] px-5 pt-12 pb-6 sm:px-8 sm:pt-16">
        <p className="rise flex items-center gap-2 font-display text-[15px] text-muted">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-lime" />
          Support
        </p>
        <h1 className="rise rise-1 mt-4 font-display text-[44px] leading-[0.92] font-medium tracking-[-0.06em] [text-wrap:balance] sm:text-[64px] sm:leading-[0.9]">
          Answers
          <br />
          <span>before you print.</span>
        </h1>
        <p className="mt-5 max-w-[52ch] text-[14.5px] leading-relaxed text-quiet sm:text-[16px]">
          The things shop owners ask us before they print the poster.
          {email ? " If your question is not here, write to us and a person will answer." : null}
        </p>
        {email ? (
          <a
            href={`mailto:${email}?subject=Question%20about%20Kept`}
            className="press mt-5 inline-flex items-center gap-2 rounded-full bg-lime px-5 py-3 text-[14.5px] font-medium text-shopink transition hover:bg-accent-hover"
          >
            Email {email}
          </a>
        ) : null}
      </section>

      <section className="mx-auto max-w-[900px] px-5 py-8 sm:px-8">
        <div className="border-b border-shopink/15">
          {faqs.map((item) => (
            <FaqItem
              key={item.q}
              q={item.q}
              a={item.a}
              questionClassName="text-[16.5px] leading-snug tracking-[-0.01em]"
              answerClassName="max-w-[64ch]"
            />
          ))}
        </div>
      </section>

      <section className="mx-auto grid max-w-[900px] gap-3 px-5 py-8 sm:grid-cols-3 sm:px-8">
        {[
          { href: "/features", title: "All features", body: "Everything your shop gets." },
          { href: "/cards", title: prepaidEnabled() ? "Eight card kinds" : "Seven card kinds", body: "Pick the one that fits you." },
          { href: "/design", title: "Free design", body: "Send your logo, get a card." },
        ].map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="press rounded-[16px] border border-shopink/15 bg-sheet p-5 transition hover:border-shopink/35"
          >
            <div className="font-display text-[16px] font-semibold">{link.title}</div>
            <p className="mt-1 text-[14px] leading-[1.5] text-quiet">{link.body}</p>
          </Link>
        ))}
      </section>

      <SiteFooter />
    </main>
  );
}
