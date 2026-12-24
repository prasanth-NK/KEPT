import type { Metadata } from "next";
import Link from "next/link";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { prepaidEnabled } from "@/lib/cards/prepaid-switch";

// Render on each request, so the support address and company details come
// from the running environment, not from the values at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Features · Kept",
  description:
    `Apple and Google Wallet, ${prepaidEnabled() ? "eight" : "seven"} card kinds, lock screen notes, nearby reminders, reviews, referrals, messages and a counter that runs on any tablet.`,
};

const groups = [
  {
    title: "The card in their phone",
    items: [
      {
        title: "In Apple Wallet and Google Wallet",
        body: "Customers scan a QR code and add the card in seconds. No app, no account, no paper card to lose.",
      },
      {
        title: "Your colours and a logo",
        body: "Set the colours, add a logo and a photo of the shop. The card looks like your shop, not ours.",
      },
      {
        title: prepaidEnabled() ? "Eight kinds of card" : "Seven kinds of card",
        body: prepaidEnabled()
          ? "Stamps, spin to win, points, levels, prepaid, membership, visit packs and coupons."
          : "Stamps, spin to win, points, levels, membership, visit packs and coupons.",
      },
      {
        title: "A note on every stamp",
        body: "Each stamp puts a short line on the lock screen: how many to go, or that the reward is ready.",
      },
      {
        title: "Comes up near your shop",
        body: "Add your locations. Where the wallet supports it, the card can appear when a customer with it walks past.",
      },
    ],
  },
  {
    title: "At the counter",
    items: [
      {
        title: "One visit at a time",
        body: "A card can earn one visit every three hours, and the short code changes every 20 seconds. Two taps cannot both land.",
      },
      {
        title: "Runs on any old tablet",
        body: "The counter is a web page. Prop up an old iPad, an Android tablet or a spare phone.",
      },
      {
        title: "A login for every staff member",
        body: "Each visit records the person who added it, so two people at the counter never overwrite each other.",
      },
      {
        title: "A gift at halfway",
        body: "A small thank-you at the halfway mark, so the second half of the card fills faster.",
      },
      {
        title: "Birthday bonus",
        body: "Customers who share a birthday get one gift stamp that day.",
      },
    ],
  },
  {
    title: "Messages that bring people back",
    items: [
      {
        title: "Win-back when someone is late",
        body: "Kept learns each customer's usual gap. When someone is much later than usual, one friendly message goes out.",
      },
      {
        title: "Bring a friend",
        body: "Both cards get a bonus when a friend joins and visits. You set how many friends pay out.",
      },
      {
        title: "More Google reviews",
        body: "After the visits you choose, the card asks for a private rating. Every customer then sees your Google review link.",
      },
      {
        title: "Messages to the right group",
        body: "Write to everyone, your regulars, cards close to a reward, or people you have not seen in a month.",
      },
      {
        title: "Offers with a last day",
        body: "Put 20% off on the card until a date. Staff mark it used, and you see how many people used it.",
      },
      {
        title: "Quiet hours",
        body: "Nothing buzzes at night. A late message waits for morning, and you set how many messages a week a customer gets.",
      },
    ],
  },
  {
    title: "Posters, numbers and your data",
    items: [
      {
        title: "Posters, table tents and a story",
        body: "Print a counter poster or a table tent, or save an Instagram story with your QR code. Each one has its own tag.",
      },
      {
        title: "Numbers that matter",
        body: "Visits, returning customers, rewards and which poster or story brought people in.",
      },
      {
        title: "Your customers stay yours",
        body: "Each shop's data is kept separate and used only to run that shop's card. A customer can delete the pass any time.",
      },
    ],
  },
];

export default function FeaturesPage() {
  return (
    <>
      <main className="bg-wall text-shopink">
        <SiteHeader active="Features" />

        <div className="mx-auto max-w-[1140px] px-5 sm:px-8">
          <section className="pt-12 pb-10 sm:pt-16">
            <div className="rise inline-flex items-center gap-2.5 rounded-full border border-shopink/15 bg-sheet px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-quiet">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-lime" />
              <span>Every plan. The free one too.</span>
            </div>
            <h1 className="rise rise-1 mt-5 max-w-[14ch] font-display text-[48px] leading-[0.92] font-medium tracking-[-0.055em] [text-wrap:balance] sm:text-[68px] sm:leading-[0.9]">
              Everything the card should do
            </h1>
            <p className="rise rise-2 mt-5 max-w-[54ch] text-[17.5px] leading-[1.58] text-quiet">
              Here is the whole list, from the first scan to the next visit. Nothing below is held
              back for a bigger plan.
            </p>
          </section>

          {groups.map((group, index) => (
            <section
              key={group.title}
              className={`grid gap-8 border-t border-shopink/15 py-12 lg:grid-cols-[0.65fr_1.35fr] lg:gap-16 ${
                index === 0 ? "border-t-0 pt-6" : ""
              }`}
            >
              <div>
                <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
                  Section {String(index + 1).padStart(2, "0")}
                </span>
                <h2 className="mt-2 max-w-[16ch] font-display text-[28px] leading-[1.04] font-medium tracking-[-0.035em] sm:text-[34px]">
                  {group.title}
                </h2>
              </div>
              <ul className="grid gap-4 sm:grid-cols-2">
                {group.items.map((item) => (
                  <li key={item.title} className="editorial-card rounded-[24px] border border-shopink/14 bg-sheet p-5">
                    <h3 className="font-display text-[18px] font-medium leading-snug">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-[14.5px] leading-[1.55] text-quiet">
                      {item.body}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <section className="pb-20">
            <div className="rounded-[40px] bg-shopink px-6 py-10 text-wall sm:px-10 sm:py-12">
              <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-lime">
                Get started
              </div>
              <h2 className="mt-3 max-w-[18ch] font-display text-[38px] leading-[0.98] font-medium tracking-[-0.05em] sm:text-[52px]">
                Pick a card and see it on a phone
              </h2>
              <p className="mt-4 max-w-[48ch] text-[16.5px] leading-[1.55] text-wall/75">
                {prepaidEnabled() ? "All eight" : "All seven"} card kinds are free to try. Make one in minutes, or send your logo and we
                design the card for you.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  href="/signup"
                  className="press rounded-full bg-lime px-6 py-3.5 text-[15px] font-semibold text-shopink transition hover:bg-accent-hover"
                >
                  Start free
                </Link>
                <Link
                  href="/cards"
                  className="press rounded-full border border-white/25 px-5 py-3.5 text-[15px] font-medium text-wall transition hover:border-white/55"
                >
                  See every card type
                </Link>
              </div>
            </div>
          </section>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
