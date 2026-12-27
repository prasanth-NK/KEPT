import Link from "next/link";
import HeroWalletMotion from "@/components/HeroWalletMotion";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { WalletCardPreview, type WalletCardPreviewProps } from "@/components/ui/WalletCardPreview";
import { FREE_VISITS, PRICE_TEXT, VAT_EXAMPLE } from "@/lib/billing/plans";
import { brand } from "@/lib/brand";
import { prepaidEnabled } from "@/lib/cards/prepaid-switch";
import { moneyWhole } from "@/lib/money";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

type ShowcaseCard = WalletCardPreviewProps & {
  title: string;
  caption: string;
};

const showcaseCards: ShowcaseCard[] = [
  {
    title: "Stamps",
    caption: "Collect stamps on each visit. A full card earns the reward.",
    shopName: "Alder & Oat",
    location: "Soho, London",
    initials: "AO",
    background: "#3B2A20",
    foreground: "#FBF6EC",
    accent: "#E8D3AE",
    muted: "#E3D3C0",
    kind: "stamps",
    metricValue: "5/8",
    stampsEarned: 5,
    stampsTotal: 8,
    rewardText: "Free flat white",
    memberName: "Hannah P.",
    memberCode: "K4M8TA",
  },
  {
    title: "Spin to win",
    caption: "A full stamp card spins a prize wheel on the customer’s card.",
    shopName: "Kestrel Barbers",
    location: "Northern Quarter, Manchester",
    initials: "KB",
    background: "#1E1F24",
    foreground: "#F8F8FA",
    accent: "#D8A25E",
    muted: "#C6C8D0",
    kind: "spin",
    metricValue: "6/8",
    stampsEarned: 6,
    stampsTotal: 8,
    rewardLabel: "Top prize",
    rewardText: "Free cut and finish",
    memberName: "Hannah P.",
    memberCode: "K4M8TA",
  },
  {
    title: "Points",
    caption: "Customers earn points on each visit and spend them on a reward.",
    shopName: "Heather & Pine",
    location: "Stockbridge, Edinburgh",
    initials: "HP",
    background: "#261A36",
    foreground: "#F7F3FB",
    accent: "#C5A3EB",
    muted: "#D4C5E8",
    kind: "points",
    metricValue: "40",
    pointsEarned: 40,
    pointsGoal: 60,
    rewardText: "Free scented candle",
    memberName: "Hannah P.",
    memberCode: "K4M8TA",
  },
  {
    title: "Levels",
    caption: "Regulars move up through levels as their visits add up.",
    shopName: "Tidepool Coffee",
    location: "North Laine, Brighton",
    initials: "TC",
    background: "#14304A",
    foreground: "#F4F9FC",
    accent: "#8FD3E8",
    muted: "#BBD7E6",
    kind: "levels",
    metricValue: "Silver",
    levels: ["Regular", "Silver", "Gold"],
    activeLevelIndex: 1,
    rewardLabel: "Top perk",
    rewardText: "Free pastry",
    memberName: "Hannah P.",
    memberCode: "K4M8TA",
  },
  {
    title: "Membership",
    caption: "A set number of visits each month, paid at the counter.",
    shopName: "Marlow Pilates",
    location: "Clifton, Bristol",
    initials: "MP",
    background: "#4A2336",
    foreground: "#FFF7FA",
    accent: "#F2B8C6",
    muted: "#E6C7D4",
    kind: "membership",
    metricValue: "2",
    visitsLeft: 2,
    validNote: "This month",
    rewardLabel: "Member",
    rewardText: "Pilates club",
    memberName: "Hannah P.",
    memberCode: "K4M8TA",
  },
  {
    title: "Visit pack",
    caption: "A bundle of visits, used one at a time.",
    shopName: "Linden Nail Studio",
    location: "Jesmond, Newcastle",
    initials: "LN",
    background: "#203338",
    foreground: "#F2F8F9",
    accent: "#9ED9C7",
    muted: "#BFD3D8",
    kind: "pack",
    metricValue: "7",
    visitsLeft: 7,
    validNote: "Valid for 180 days",
    rewardLabel: "Pack",
    rewardText: "10 manicure pack",
    memberName: "Hannah P.",
    memberCode: "K4M8TA",
  },
  {
    title: "Coupon",
    caption: "A one-use offer for new customers.",
    shopName: "Bramble Bakery",
    location: "Stokes Croft, Bristol",
    initials: "BB",
    background: "#163A24",
    foreground: "#F5FAF6",
    accent: "#A7E67F",
    muted: "#C4DCC9",
    kind: "coupon",
    metricValue: "1",
    couponHeadline: "Ready to use",
    couponNote: "Once only",
    rewardLabel: "Offer",
    rewardText: "20% off your first order",
    memberName: "Hannah P.",
    memberCode: "K4M8TA",
  },
];

const steps = [
  {
    title: "Put up your poster",
    body: "Customers scan the A4 poster at your till to join.",
  },
  {
    title: "They join",
    body: "They type their first name. No app and no account to make.",
  },
  {
    title: "Save the card",
    body: "The card goes into Apple Wallet on iPhone or Google Wallet on Android.",
  },
  {
    title: "Stamp each visit",
    body: "At the counter, key in the member code and 6-digit code, or scan the QR. A full card earns the reward.",
  },
];

export default async function Page() {
  // Keep seeding demo shops on home request for development/test previews.
  await ensureSeed();
  const hasPrepaid = prepaidEnabled();
  const kindCount = hasPrepaid ? 8 : 7;

  return (
    <div className="min-h-screen overflow-x-clip bg-[var(--kept-bg)] text-[var(--kept-ink)]">
      <SiteHeader />

      <main>
        {/* 1. Hero */}
        <section className="mx-auto max-w-[var(--kept-max-width)] px-5 pt-10 pb-14 sm:px-8 sm:pt-14 lg:pt-16 lg:pb-20">
          <div className="grid items-center gap-12 lg:grid-cols-[1.06fr_0.94fr] lg:gap-10">
            <div>
              <p className="m-0 text-[13px] font-bold tracking-[0.01em] text-[var(--kept-ink-muted)]">
                {brand.ukSubtitle}
              </p>

              <h1 className="mt-3 max-w-[14ch] text-[48px] leading-[1.03] tracking-[-0.04em] sm:text-[60px] lg:text-[64px] lg:leading-[66px]">
                <span className="font-light">Your regulars,</span>
                <br />
                <span className="font-extrabold">right in their phone’s wallet.</span>
              </h1>

              <p className="mt-5 max-w-[46ch] text-[17px] leading-[25px] text-[var(--kept-ink-muted)] sm:text-[18px] sm:leading-[27px]">
                Give customers a stamp card that lives in Apple Wallet or Google Wallet. They join
                from your poster, and your staff stamp it at the counter.
              </p>

              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <Link href="/signup" className="kept-btn kept-btn-primary kept-btn-lg">
                  Start free →
                </Link>
                <a href="#how-it-works" className="kept-btn kept-btn-secondary kept-btn-lg">
                  See how it works
                </a>
              </div>

              <ul className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-[14px] font-medium text-[var(--kept-ink)]">
                {[
                  "No card needed to start",
                  "Works in Apple Wallet and Google Wallet",
                  "Printable A4 poster",
                ].map((item) => (
                  <li key={item} className="inline-flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--kept-green)] text-[11px] font-extrabold text-[var(--kept-ink)]"
                    >
                      ✓
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex justify-center">
              <HeroWalletMotion />
            </div>
          </div>
        </section>

        {/* 2. Seven card types */}
        <section
          id="card-types"
          className="scroll-mt-24 bg-[var(--kept-surface)] py-16 sm:py-20"
        >
          <div className="mx-auto max-w-[var(--kept-max-width)] px-5 sm:px-8">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <h2 className="m-0 max-w-[20ch] text-[36px] leading-[1.08] tracking-[-0.035em] sm:text-[44px] sm:leading-[48px]">
                <span className="font-light">
                  {hasPrepaid ? "Eight card types," : "Seven card types,"}
                </span>
                <br />
                <span className="font-extrabold">one for how your shop works.</span>
              </h2>
              <div className="max-w-[34ch] space-y-2">
                <p className="m-0 text-[15px] leading-[22px] text-[var(--kept-ink-muted)]">
                  Pick one when you set up. Each shop chooses its own colours, shown here on example
                  shops.
                </p>
                <Link
                  href="/cards"
                  className="inline-flex items-center gap-1.5 text-[14px] font-bold text-[var(--kept-ink)] underline decoration-[var(--kept-border-strong)] underline-offset-4 hover:decoration-[var(--kept-ink)]"
                >
                  Try all {kindCount} card types →
                </Link>
              </div>
            </div>

            {/* Swipeable track on phone, 4-col grid on wider screens */}
            <div className="mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 md:grid md:grid-cols-2 md:overflow-visible md:pb-0 lg:grid-cols-4">
              {showcaseCards.map((item) => (
                <article
                  key={item.title}
                  className="flex w-[280px] shrink-0 snap-start flex-col rounded-[24px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-4 shadow-[var(--kept-shadow-sm)] md:w-auto"
                >
                  <WalletCardPreview {...item} className="rounded-[18px]" />
                  <h3 className="mt-4 text-[18px] font-bold tracking-[-0.02em] text-[var(--kept-ink)]">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-[14px] leading-[20px] text-[var(--kept-ink-muted)]">
                    {item.caption}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 3. From poster to regular in four steps */}
        <section
          id="how-it-works"
          className="mx-auto max-w-[var(--kept-max-width)] scroll-mt-24 px-5 py-16 sm:px-8 sm:py-20"
        >
          <h2 className="m-0 text-[36px] leading-[1.08] tracking-[-0.035em] sm:text-[44px] sm:leading-[48px]">
            <span className="font-extrabold">From poster to regular</span>{" "}
            <span className="font-light">in four steps.</span>
          </h2>

          <div className="mt-8 grid gap-4 rounded-[28px] bg-[var(--kept-surface)] p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-4">
            {steps.map((step, index) => (
              <div
                key={step.title}
                className="flex flex-col rounded-[20px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-5"
              >
                <span className="grid h-8 w-8 place-items-center rounded-full bg-[var(--kept-green)] text-[14px] font-extrabold text-[var(--kept-ink)]">
                  {index + 1}
                </span>
                <h3 className="mt-4 text-[18px] font-bold tracking-[-0.02em] text-[var(--kept-ink)]">
                  {step.title}
                </h3>
                <p className="mt-1.5 text-[14.5px] leading-[21px] text-[var(--kept-ink-muted)]">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Pricing summary */}
        <section className="bg-[var(--kept-surface)] py-16 sm:py-20">
          <div className="mx-auto max-w-[var(--kept-max-width)] px-5 sm:px-8">
            <div className="text-center">
              <h2 className="m-0 text-[36px] leading-[1.08] tracking-[-0.035em] sm:text-[44px] sm:leading-[48px]">
                <span className="font-extrabold">{FREE_VISITS} visits free.</span>
                <br />
                <span className="font-light">Then {PRICE_TEXT.month}.</span>
              </h2>
            </div>

            <div className="mx-auto mt-9 grid max-w-[980px] gap-6 md:grid-cols-2">
              <article className="flex flex-col justify-between rounded-[28px] bg-[var(--kept-green)] p-8 text-[var(--kept-ink)]">
                <div>
                  <div className="text-[15px] font-bold">Free</div>
                  <div className="mt-2 flex flex-wrap items-baseline gap-2.5">
                    <span className="text-[52px] font-extrabold leading-none tracking-[-0.03em]">
                      {moneyWhole(0)}
                    </span>
                    <span className="text-[15.5px] font-semibold">
                      for your first {FREE_VISITS} visits
                    </span>
                  </div>
                  <p className="mt-1.5 text-[15px] font-medium">No card needed. No time limit.</p>
                  <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                    {[
                      `${FREE_VISITS} counter visits`,
                      `All ${kindCount} card types`,
                      "Unlimited customers",
                      "Apple & Google Wallet",
                      "Printable A4 poster",
                      "Messages, offers & reviews",
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-[14.5px] font-medium">
                        <span
                          aria-hidden="true"
                          className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--kept-ink)] text-[11px] font-extrabold text-white"
                        >
                          ✓
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-7">
                  <Link href="/signup" className="kept-btn kept-btn-dark kept-btn-lg w-full">
                    Start free →
                  </Link>
                </div>
              </article>

              <article className="flex flex-col justify-between rounded-[28px] bg-[var(--kept-ink)] p-8 text-white">
                <div>
                  <div className="text-[15px] font-bold">Unlimited</div>
                  <div className="mt-2 flex flex-wrap items-baseline gap-2.5">
                    <span className="text-[52px] font-extrabold leading-none tracking-[-0.03em]">
                      {PRICE_TEXT.monthAmount}
                    </span>
                    <span className="text-[15px] font-semibold text-[#b2b8b3]">+ VAT a month</span>
                  </div>
                  <p className="mt-1.5 text-[14.5px] text-[#b2b8b3]">
                    Or {PRICE_TEXT.year}.
                  </p>
                  <ul className="mt-6 grid gap-3">
                    {[
                      "Everything in Free, with no visit limit",
                      "Your counter never pauses",
                      "Keep every customer card you collect",
                      "Cancel any time from Plan & billing",
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-[15px]">
                        <span
                          aria-hidden="true"
                          className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--kept-green)] text-[11px] font-extrabold text-[var(--kept-ink)]"
                        >
                          ✓
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-7">
                  <Link href="/signup" className="kept-btn kept-btn-primary kept-btn-lg w-full">
                    Start free, upgrade later →
                  </Link>
                </div>
              </article>
            </div>

            <p className="mt-6 text-center text-[15px] text-[var(--kept-ink-muted)]">
              Prices are for Unlimited. {VAT_EXAMPLE}
            </p>
          </div>
        </section>

        {/* 5. Closing CTA banner */}
        <section className="mx-auto max-w-[var(--kept-max-width)] px-5 pt-16 sm:px-8">
          <div className="flex flex-col items-start justify-between gap-6 rounded-[32px] bg-[var(--kept-green)] px-7 py-10 sm:flex-row sm:items-center sm:px-14 sm:py-14">
            <h2 className="m-0 text-[34px] leading-[1.08] tracking-[-0.035em] text-[var(--kept-ink)] sm:text-[48px] sm:leading-[52px]">
              <span className="font-light">Set up your</span>{" "}
              <span className="font-extrabold">stamp card.</span>
            </h2>
            <Link href="/signup" className="kept-btn kept-btn-dark kept-btn-lg w-full sm:w-auto">
              Start free →
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
