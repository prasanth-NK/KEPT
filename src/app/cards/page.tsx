import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import QRCode from "qrcode";
import CardChooser, { type ChooserCard } from "@/components/CardChooser";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import type { CardKind } from "@/lib/cards/kind";
import { money, moneyWhole } from "@/lib/money";
import { CARD_MATERIALS } from "@/lib/cards/materials";
import { couponValidUntil } from "@/lib/coupon";
import { pointsConfig } from "@/lib/points";
import { baseUrlFrom } from "@/lib/request";
import {
  DEMO_COUPON_SLUG,
  DEMO_LEVELS_SLUG,
  DEMO_MEMBERSHIP_SLUG,
  DEMO_PACK_SLUG,
  DEMO_POINTS_SLUG,
  DEMO_PREPAID_SLUG,
  DEMO_SHOP_SLUG,
  DEMO_SPIN_SLUG,
  ensureSeed,
} from "@/lib/seed";
import { getShopBySlug } from "@/lib/shops";
import { prepaidEnabled } from "@/lib/cards/prepaid-switch";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Which card do you want? · Kept",
  description:
    prepaidEnabled()
      ? "Pick from eight card kinds for your shop: stamps, spin, points, levels, prepaid, membership, pack and coupon."
      : "Pick from seven card kinds for your shop: stamps, spin, points, levels, membership, pack and coupon.",
  robots: { index: false, follow: false },
};

async function qr(url: string): Promise<string> {
  return QRCode.toString(url, {
    type: "svg",
    margin: 0,
    width: 200,
    color: { dark: "#14160F", light: "#FFFFFF" },
  });
}

const nowDateFallback = true; // uses CARD_MATERIALS from @/lib/cards/materials

export default async function CardsPage() {
  await ensureSeed();
  const slugs: Array<{ kind: CardKind; slug: string }> = [
    { kind: "stamps", slug: DEMO_SHOP_SLUG },
    { kind: "spin", slug: DEMO_SPIN_SLUG },
    { kind: "points", slug: DEMO_POINTS_SLUG },
    { kind: "levels", slug: DEMO_LEVELS_SLUG },
    { kind: "prepaid", slug: DEMO_PREPAID_SLUG },
    { kind: "membership", slug: DEMO_MEMBERSHIP_SLUG },
    { kind: "pack", slug: DEMO_PACK_SLUG },
    { kind: "coupon", slug: DEMO_COUPON_SLUG },
  ];

  const fallbackShopNames: Record<CardKind, string> = {
    stamps: "Marlow Coffee",
    spin: "Marlow Bar",
    points: "Casa Verde Bakery",
    levels: "Marlow Cuts",
    prepaid: "Marlow Deli",
    membership: "Marlow Nails",
    pack: "Marlow Pilates",
    coupon: "Hearth Loaf",
  };
  const shops = await Promise.all(slugs.map((item) => getShopBySlug(item.slug)));
  const base = baseUrlFrom(await headers());
  const qrs = await Promise.all(
    slugs.map((item, idx) =>
      qr(shops[idx] ? `${base}/join/${shops[idx]!.slug}` : `${base}/signup?kind=${item.kind}`),
    ),
  );
  const now = Date.now();
  const points = shops[2] ? pointsConfig(shops[2]) : { pointsPerVisit: 25, rewardPoints: 60 };
  const demoPoints = Math.min(points.pointsPerVisit, Math.max(1, points.rewardPoints - 1));
  const couponEndMs = shops[7] ? couponValidUntil(shops[7], now) : now + 30 * 86_400_000;
  const couponUntil = new Date(couponEndMs).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

  const previews: Array<Omit<ChooserCard, "joinUrl" | "qrSvg" | "shopName" | "material">> = [
    {
      id: "stamps",
      title: "Stamps",
      description: "A stamp each visit. A full card earns the free reward.",
      memberName: "Ana R.",
      kindLabel: "STAMPS",
      progress: "3/8",
      headline: "YOUR STAMPS",
      value: "3",
      unit: "of 8",
      toGo: "5 to go",
      rewardLabel: "REWARD",
      reward: "A free flat white",
      dots: { earned: 3, total: 8 },
    },
    {
      id: "spin",
      title: "Spin to win",
      description: "A stamp each visit. A full card spins a wheel for one of your prizes.",
      memberName: "Ana R.",
      kindLabel: "SPIN TO WIN",
      progress: "3/8",
      headline: "YOUR STAMPS",
      value: "3",
      unit: "of 8",
      toGo: "5 to go",
      rewardLabel: "PRIZES",
      reward: "A pint, nachos or a margarita",
      dots: { earned: 3, total: 8 },
    },
    {
      id: "points",
      title: "Points",
      description: "Points for every visit, towards a reward you choose.",
      memberName: "Ana R.",
      kindLabel: "POINTS",
      progress: String(demoPoints),
      headline: "YOUR POINTS",
      value: String(demoPoints),
      unit: "points",
      toGo: `${points.rewardPoints - demoPoints} to go`,
      rewardLabel: "NEXT REWARD",
      reward: "A free cinnamon bun",
      bar: demoPoints / points.rewardPoints,
    },
    {
      id: "levels",
      title: "Levels",
      description: "Levels by visits, each with its own perk. Members never move down.",
      memberName: "Ana R.",
      kindLabel: "LEVEL",
      progress: "Tier 1",
      headline: "YOUR LEVEL",
      value: "Regular",
      unit: "",
      toGo: "5 to Silver",
      rewardLabel: "YOUR PERK",
      reward: "Thanks for coming back",
      detail: "Gold at 12 visits",
      bar: 0.42,
    },
    {
      id: "prepaid",
      title: "Prepaid",
      description: "They top up a balance and pay with it on later visits.",
      memberName: "Ana R.",
      kindLabel: "BALANCE",
      progress: money(4250),
      headline: "YOUR BALANCE",
      value: money(4250),
      unit: "",
      toGo: "Ready to spend",
      rewardLabel: "TOP UP",
      reward: "10% extra on every top-up",
      detail: "Balance never expires",
      bar: 0.65,
    },
    {
      id: "membership",
      title: "Membership",
      description: "A set number of visits every month or week, paid at the counter.",
      memberName: "Ana R.",
      kindLabel: "MEMBERSHIP",
      progress: "1 LEFT",
      headline: "VISITS LEFT",
      value: "1",
      unit: "of 2",
      toGo: "Renews 2 Jan",
      rewardLabel: "PLAN",
      reward: "Nail club",
      detail: `${moneyWhole(6500)} a month`,
      bar: 0.5,
    },
    {
      id: "pack",
      title: "Visit pack",
      description: "A pack of visits sold upfront, such as 10 classes.",
      memberName: "Ana R.",
      kindLabel: "VISIT PACK",
      progress: "7/10",
      headline: "VISITS LEFT",
      value: "7",
      unit: "of 10",
      toGo: "Valid until 21 May",
      rewardLabel: "PACK",
      reward: "10 class pack",
      detail: `${moneyWhole(15000)} · 180 days`,
      bar: 0.7,
    },
    {
      id: "coupon",
      title: "Coupon",
      description: "One offer, used once. Show it at the counter before it ends.",
      memberName: "Ana R.",
      kindLabel: "COUPON",
      progress: "1 USE",
      headline: "YOUR COUPON",
      value: "20% off",
      unit: "",
      toGo: "One use only",
      rewardLabel: "OFFER",
      reward: "20% off your first loaf",
      status: "READY",
      detail: `Valid until ${couponUntil}`,
    },
  ];

  const prepaid = prepaidEnabled();
  const cards: ChooserCard[] = previews.map((preview, index) => ({
    ...preview,
    joinUrl: shops[index] ? `${base}/join/${slugs[index].slug}` : `${base}/signup?kind=${preview.id}`,
    qrSvg: qrs[index],
    shopName: shops[index]?.name ?? fallbackShopNames[preview.id],
    material: CARD_MATERIALS[preview.id],
  })).filter((card) => prepaid || card.id !== "prepaid");

  return (
    <div className="min-h-screen overflow-x-clip bg-wall text-shopink">
      <SiteHeader active="Card types" />

      <main className="specimen-grid pb-14">
        <div className="mx-auto max-w-[1180px] px-4 sm:px-8">
          <div className="pt-10 text-center sm:pt-14">
            <div className="rise inline-flex items-center gap-2.5 rounded-full border border-shopink/15 bg-sheet px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-quiet">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-lime" />
              <span>{prepaid ? "08" : "07"} Live Wallet Formats</span>
            </div>
            <h1 className="rise rise-1 mx-auto mt-5 max-w-[16ch] font-display text-[48px] font-medium leading-[0.94] tracking-[-0.055em] [text-wrap:balance] sm:text-[68px] sm:leading-[0.9]">
              Pick the card your shop needs
            </h1>
            <p className="rise rise-2 mx-auto mt-4 max-w-[46ch] text-[17px] leading-[1.55] text-quiet">
              {prepaid ? "All eight are real and live." : "All seven are real and live."} Scan one with a phone and join, then open the counter
              and stamp it.
            </p>
          </div>

          <CardChooser cards={cards} />

          <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-shopink/15 pt-5 text-[14px] text-quiet">
            <span>Apple Wallet &amp; Google Wallet ready out of the box.</span>
            <span className="flex flex-wrap gap-x-6 gap-y-2">
              <Link href="/features" className="transition hover:text-shopink">
                All features
              </Link>
              <Link href="/pricing" className="transition hover:text-shopink">
                Prices
              </Link>
              <Link href="/design" className="transition hover:text-shopink">
                Free card design
              </Link>
            </span>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
