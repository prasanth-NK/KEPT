import { headers } from "next/headers";
import Link from "next/link";
import FaqItem from "@/components/FaqItem";
import HomeStory from "@/components/HomeStory";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import Studio from "@/components/Studio";
import { supportEmail } from "@/lib/brand";
import { FREE_VISITS, PRICE_TEXT } from "@/lib/billing/plans";
import { renderPass } from "@/lib/pass/service";
import type { CardState } from "@/lib/pass/types";
import { baseUrlFrom } from "@/lib/request";
import { ensureSeed } from "@/lib/seed";
import { googleConfigured } from "@/lib/wallet/google";
import { prepaidEnabled } from "@/lib/cards/prepaid-switch";

export const dynamic = "force-dynamic";

const marqueeShops = [
  "Coffee & Espresso Bars",
  "Neighborhood Bakeries",
  "Barbershops",
  "Yoga & Pilates Studios",
  "Wine & Bottle Shops",
  "Nail & Beauty Salons",
  "Bookshops",
  "Matcha & Tea Houses",
];

const faqs = [
  {
    q: "Do my customers need to download an app?",
    a: "No. They scan your QR poster, type their first name, and add the card directly to Apple Wallet or Google Wallet.",
  },
  {
    q: "Will this work for customers on Android?",
    a: "Yes. Every shop gets both an Apple Wallet pass and a Google Wallet pass. Stamps reach the same card regardless of phone.",
  },
  {
    q: "How do staff add stamps at the counter?",
    a: "Open the counter tool on any phone, tablet, or register browser. Scan the card or enter their member code.",
  },
  {
    q: "Can you design the card for my shop?",
    a: "Yes, for free. Send your logo and colours on our design page and we will build your pass and email it within one working day.",
  },
  {
    q: "Are all card types included in every plan?",
    a: prepaidEnabled()
      ? "Yes. Stamps, spin to win, points, levels, prepaid balance, memberships, visit packs, and coupons are all included from day one."
      : "Yes. Stamps, spin to win, points, levels, memberships, visit packs, and coupons are all included from day one.",
  },
];

export default async function Page() {
  const email = supportEmail();
  const baseUrl = baseUrlFrom(await headers());
  const seeded = await ensureSeed();
  const googleReady = googleConfigured();

  const card = seeded?.card;
  if (card) {
    await renderPass(card.serial, baseUrl);
  }
  const studioCard: CardState = card?.content ?? {
    shopName: "Marlow Coffee",
    shopSlug: "marlow-coffee",
    reward: "A free flat white",
    stamps: 3,
    stampsNeeded: 8,
    memberName: "Ana R.",
    memberCode: "K4M8TA",
    colors: { background: "#3B2A20", foreground: "#FBF6EC", accent: "#8BE75C" },
    note: "3 of 8 stamps collected.",
    kind: "stamps",
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-wall text-shopink">
      <SiteHeader />

      <main>
        <section className="specimen-grid border-b border-shopink/12">
          <div className="mx-auto max-w-[1160px] px-5 pt-10 pb-14 sm:px-8 sm:pt-14 lg:pt-16 lg:pb-20">
            <div className="grid gap-12 lg:grid-cols-[1.06fr_0.94fr] lg:items-center lg:gap-14">
              <div>
                <div className="rise inline-flex items-center gap-2.5 rounded-full border border-shopink/15 bg-sheet/85 px-3.5 py-1.5 shadow-[0_6px_16px_-12px_rgba(20,20,16,0.2)]">
                  <span aria-hidden="true" className="h-2 w-2 rounded-full bg-lime" />
                  <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-shopink">
                    Apple Wallet · Google Wallet
                  </span>
                </div>

                <h1 className="rise rise-1 mt-6 max-w-[12.5ch] font-display text-[48px] font-medium leading-[0.92] tracking-[-0.055em] [text-wrap:balance] sm:text-[64px] lg:text-[74px]">
                  The loyalty card your regulars keep.
                </h1>

                <p className="rise rise-2 mt-6 max-w-[46ch] text-[17.5px] leading-[1.58] text-quiet">
                  Customers scan your poster and add your stamp, points, or membership card straight
                  into Apple Wallet or Google Wallet. No app to download. No sign-in wall.
                </p>

                <div className="rise rise-3 mt-8 flex flex-wrap items-center gap-3">
                  <Link
                    href="/signup"
                    className="press inline-flex items-center gap-2 rounded-full bg-lime px-6 py-3.5 text-[15px] font-semibold text-shopink transition hover:bg-accent-hover"
                  >
                    <span>Start free</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                  <Link
                    href="/cards"
                    className="press inline-flex items-center rounded-full border border-shopink/20 bg-sheet px-5 py-3.5 text-[15px] font-medium text-shopink transition hover:border-shopink/45"
                  >
                    Try all {prepaidEnabled() ? 8 : 7} card types
                  </Link>
                  <Link
                    href="/design"
                    className="px-2 py-2 text-[14.5px] font-medium text-quiet underline decoration-bottle decoration-2 underline-offset-4 transition hover:text-shopink"
                  >
                    Free card design
                  </Link>
                </div>

                <dl className="rise rise-3 mt-10 grid grid-cols-3 gap-4 border-t border-shopink/15 pt-6 sm:max-w-[520px]">
                  <div>
                    <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
                      Customer app
                    </dt>
                    <dd className="mt-1 font-display text-[22px] font-semibold tracking-[-0.03em] sm:text-[26px]">
                      Zero
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
                      Free visits
                    </dt>
                    <dd className="mt-1 font-display text-[22px] font-semibold tracking-[-0.03em] tabular-nums sm:text-[26px]">
                      {FREE_VISITS}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
                      Card formats
                    </dt>
                    <dd className="mt-1 font-display text-[22px] font-semibold tracking-[-0.03em] sm:text-[26px]">
                      {prepaidEnabled() ? 8 : 7} kinds
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rise rise-2">
                <div className="rounded-[34px] border border-shopink/15 bg-sheet p-5 shadow-[0_30px_70px_-38px_rgba(20,20,16,0.28)] sm:p-6">
                  <div className="mb-4 flex items-center justify-between gap-3 border-b border-shopink/12 pb-3">
                    <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-muted">
                      Specimen 01 · Live Interactive Pass
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-bottledeep">
                      <span className="h-1.5 w-1.5 rounded-full bg-lime" />
                      {studioCard.shopName}
                    </span>
                  </div>

                  <Studio
                    serial={card?.serial ?? ""}
                    card={studioCard}
                    googleReady={googleReady}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section aria-label="Built for local shops" className="marquee-wrap overflow-hidden border-b border-shopink/12 bg-sheet py-4">
          <div className="marquee-track items-center gap-8 font-mono text-[11.5px] uppercase tracking-[0.18em] text-quiet">
            {[...marqueeShops, ...marqueeShops].map((shop, idx) => (
              <span key={`${shop}-${idx}`} className="inline-flex items-center gap-8 whitespace-nowrap">
                <span>{shop}</span>
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-lime" />
              </span>
            ))}
          </div>
        </section>

        <HomeStory prepaidEnabled={prepaidEnabled()} />

        <div className="mx-auto max-w-[1160px] px-5 pb-20 sm:px-8">
          <section id="pricing" className="scroll-mt-28 pt-10 pb-16">
            <div className="story-in overflow-hidden rounded-[36px] border border-shopink/15 bg-sheet sm:rounded-[44px]">
              <div className="grid lg:grid-cols-[0.95fr_1.05fr]">
                <div className="flex flex-col justify-between bg-shopink p-7 text-wall sm:p-10 lg:p-12">
                  <div>
                    <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-lime">
                      <span className="h-2 w-2 rounded-full bg-lime" />
                      Transparent pricing
                    </div>
                    <h2 className="mt-5 font-display text-[36px] font-medium leading-[0.96] tracking-[-0.045em] sm:text-[46px]">
                      Free for your first {FREE_VISITS} visits.
                    </h2>
                    <p className="mt-3 max-w-[34ch] text-[15.5px] leading-[1.55] text-wall/75">
                      Run a full program with live wallet passes before paying anything.
                    </p>
                  </div>

                  <div className="mt-10 border-t border-white/12 pt-6">
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-display text-[56px] font-semibold leading-none tracking-[-0.05em] text-wall sm:text-[64px]">
                        {PRICE_TEXT.monthAmount}
                      </span>
                      <span className="font-mono text-[12px] uppercase tracking-[0.14em] text-wall/70">
                        + VAT per month · or {PRICE_TEXT.yearAmount} + VAT / yr
                      </span>
                    </div>
                    <p className="mt-2 text-[13.5px] text-wall/65">
                      Unlimited visits, unlimited cards, cancel any time.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col justify-between p-7 sm:p-10 lg:p-12">
                  <div>
                    <h3 className="font-display text-[22px] font-medium tracking-[-0.02em]">
                      Every shop starts with every feature unlocked
                    </h3>
                    <ul className="mt-6 space-y-3.5 text-[15px]">
                      {[
                        "Apple Wallet and Google Wallet passes included",
                        prepaidEnabled()
      ? "All 8 card formats: stamps, spin, points, levels, prepaid, membership, packs, coupons"
      : "All 7 card formats: stamps, spin, points, levels, membership, packs, coupons",
                        "Counter scanner, live dashboard, win-back offers, and private review capture",
                        "Free custom pass design delivered in 1 working day",
                        "Pause gracefully at 100 visits with every customer card preserved",
                      ].map((item) => (
                        <li key={item} className="flex items-start gap-3 border-b border-shopink/10 pb-3 last:border-b-0">
                          <span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-lime" />
                          <span className="leading-[1.5] text-shopink">{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-8 flex flex-wrap items-center gap-3 pt-2">
                    <Link
                      href="/signup"
                      className="press inline-flex items-center gap-2 rounded-full bg-lime px-6 py-3.5 text-[15px] font-semibold text-shopink transition hover:bg-accent-hover"
                    >
                      <span>Start free</span>
                      <span aria-hidden="true">→</span>
                    </Link>
                    <Link
                      href="/pricing"
                      className="press inline-flex items-center rounded-full border border-shopink/20 px-5 py-3.5 text-[15px] font-medium text-shopink transition hover:border-shopink/45"
                    >
                      Compare plans
                    </Link>
                    <Link
                      href="/cards"
                      className="px-2 py-2 text-[14.5px] text-quiet underline decoration-bottle decoration-2 underline-offset-4 transition hover:text-shopink"
                    >
                      Try all {prepaidEnabled() ? 8 : 7} cards
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section id="faq" className="scroll-mt-28 border-t border-shopink/15 pt-14">
            <div className="grid gap-10 lg:grid-cols-[0.72fr_1.28fr] lg:gap-14">
              <div className="story-in">
                <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted">
                  Index · Questions
                </span>
                <h2 className="mt-3 max-w-[14ch] font-display text-[34px] font-medium leading-[1.0] tracking-[-0.04em] sm:text-[44px]">
                  Questions shop owners ask first.
                </h2>
                <p className="mt-4 max-w-[34ch] text-[15px] leading-[1.58] text-quiet">
                  Everything about Apple Wallet, Android support, counter staffing, and customer data.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link
                    href="/support"
                    className="press inline-flex items-center rounded-full border border-shopink/20 bg-sheet px-4 py-2.5 text-[14px] font-medium text-shopink transition hover:border-shopink/45"
                  >
                    Read all answers
                  </Link>
                  {email ? (
                    <a
                      href={`mailto:${email}`}
                      className="inline-flex items-center px-2 py-2.5 text-[14px] text-quiet underline decoration-bottle decoration-2 underline-offset-4 hover:text-shopink"
                    >
                      Email a person
                    </a>
                  ) : null}
                </div>
              </div>

              <div className="story-in border-b border-shopink/15">
                {faqs.map((item) => (
                  <FaqItem key={item.q} q={item.q} a={item.a} />
                ))}
              </div>
            </div>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
