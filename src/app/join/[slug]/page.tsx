import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import JoinForm from "@/components/JoinForm";
import WalletPassFrame from "@/components/WalletPassFrame";
import { currentStaff } from "@/lib/auth";
import { allowanceFor } from "@/lib/billing/allowance";
import { faceForShop } from "@/lib/cards/engine";
import { materialForShopColors } from "@/lib/cards/materials";
import { normaliseJoinSource } from "@/lib/join";
import { ensureSeed } from "@/lib/seed";
import { getShopBySlug } from "@/lib/shops";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  await ensureSeed();
  const { slug } = await params;
  const shop = await getShopBySlug(slug);
  return {
    title: shop ? `Join ${shop.name}` : "Join",
    robots: { index: false, follow: false },
  };
}

export default async function JoinPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ ref?: string; src?: string; new?: string; slow?: string }>;
}) {
  await ensureSeed();
  const { slug } = await params;
  const shop = await getShopBySlug(slug);
  if (!shop) notFound();
  const query = await searchParams;
  const ref = (query.ref ?? "").trim().toUpperCase().slice(0, 8);
  const source = normaliseJoinSource(query.src);

  // The owner lands here right after signup. Confirm the session belongs to
  // this shop before showing setup links; a shared join link stays clean.
  const viewer = query.new === "1" ? await currentStaff() : null;
  const justCreated = viewer?.shop.id === shop.id;

  const face = faceForShop(shop);
  const material = materialForShopColors(shop.colors, face.kind);
  const allowance = await allowanceFor(shop.id);
  const cardWord =
    face.kind === "coupon"
      ? "coupon"
      : face.kind === "points"
        ? "points card"
        : face.kind === "spin"
          ? "spin card"
          : face.kind === "levels"
            ? "level card"
            : face.kind === "prepaid"
              ? "prepaid card"
              : face.kind === "membership"
                ? "membership card"
                : face.kind === "pack"
                  ? "visit pack"
                  : "stamp card";

  return (
    <div className="min-h-screen bg-wall text-shopink">
      <main className="mx-auto flex min-h-screen w-full max-w-md flex-col px-5 py-8">
        <header className="flex items-center justify-between">
          <span className="flex items-center gap-2.5">
            <span
              className="grid h-8 w-8 place-items-center rounded-full shadow-sm"
              style={{ backgroundColor: material.accent }}
            >
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: material.accentText }} />
            </span>
            <span className="font-display text-[15px] font-semibold tracking-[-0.02em]">{shop.name}</span>
          </span>
          <span className="rounded-full border border-shopink/15 bg-sheet px-3 py-1 font-mono text-[9.5px] uppercase tracking-[0.16em] text-quiet">
            Join
          </span>
        </header>

        {justCreated ? (
          <div className="mt-5 rounded-[24px] border border-lime bg-sheet p-5 shadow-[0_14px_32px_-20px_rgba(20,20,16,0.2)]">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-bottledeep">
              Your shop is live
            </p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-quiet">
              This is the join page customers see. Share this link or print its QR.
            </p>
            <p className="mt-1 font-mono text-[11px] text-muted">
              {allowance.plan === "unlimited"
                ? "Unlimited plan"
                : `Free plan · ${allowance.used} of ${allowance.limit} visits used`}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                href="/counter"
                className="press rounded-full bg-lime px-4 py-2 text-[12.5px] font-semibold text-shopink transition hover:bg-accent-hover"
              >
                Open the counter
              </Link>
              <Link
                href="/counter/poster"
                className="press rounded-full border border-shopink/20 bg-wall px-3.5 py-2 text-[12px] font-medium text-shopink transition hover:border-shopink/45"
              >
                Print the poster
              </Link>
              <Link
                href="/counter/plan"
                className="press rounded-full border border-shopink/20 bg-wall px-3.5 py-2 text-[12px] font-medium text-shopink transition hover:border-shopink/45"
              >
                Plan &amp; billing
              </Link>
            </div>
          </div>
        ) : null}

        <div className="mt-6">
          <WalletPassFrame
            kind={face.kind}
            shopName={shop.name}
            label={face.label}
            value={face.value}
            target={face.target}
            unit={face.unit}
            toGo={face.toGo}
            reward={face.reward}
            details={face.details}
            earned={face.earned}
            total={face.total}
            dots={face.dots}
            coupon={face.coupon}
            status={face.status}
            endsMs={face.endsMs}
            material={material}
          />
        </div>

        <h1 className="mt-8 font-display text-[30px] font-medium leading-[1.06] tracking-[-0.04em]">
          {allowance.paused ? "This card is paused." : `Get your ${cardWord}`}
        </h1>
        <p className="mt-2 text-[14px] leading-relaxed text-quiet">
          {allowance.paused
            ? `${shop.name} is not taking new cards right now. Ask the staff for news.`
            : `Type your first name. Your ${cardWord} goes into your phone in a few seconds.`}
        </p>

        {!allowance.paused && face.kind === "stamps" && shop.welcome_stamp ? (
          <p className="mt-4 inline-flex w-fit items-center gap-2 rounded-full bg-lime px-3.5 py-1.5 text-[12px] font-semibold text-shopink">
            <span className="h-1.5 w-1.5 rounded-full bg-shopink" aria-hidden="true" />
            Your first stamp is on us
          </p>
        ) : null}

        {!allowance.paused && face.kind === "stamps" && ref && shop.referral_stamps > 0 ? (
          <p className="mt-2 inline-flex w-fit rounded-full border border-shopink/15 bg-sheet px-3.5 py-1.5 text-[12px] text-quiet">
            A friend sent you. You both get a stamp after your first visit.
          </p>
        ) : null}

        {query.slow === "1" && !allowance.paused ? (
          <p
            role="alert"
            className="mt-4 rounded-[16px] border border-warning/30 bg-warning-bg px-4 py-3 text-[12px] leading-relaxed text-warning"
          >
            Too many tries. Wait a minute, then try again.
          </p>
        ) : null}

        {allowance.paused ? (
          <div className="mt-4 rounded-[26px] border border-shopink/15 bg-sheet p-5">
            <p className="text-[12.5px] leading-relaxed text-quiet">
              A card already in a phone keeps working. Ask the staff when the shop opens again.
            </p>
          </div>
        ) : (
          <div className="mt-4 rounded-[26px] border border-shopink/14 bg-sheet p-5 shadow-[0_18px_40px_-28px_rgba(20,20,16,0.2)]">
            <JoinForm
              slug={shop.slug}
              shopName={shop.name}
              refCode={ref || undefined}
              source={source}
              kind={face.kind}
            />
          </div>
        )}

        <p className="mt-5 text-[12px] leading-relaxed text-quiet">
          {allowance.paused
            ? "Nothing is lost. The shop keeps every card and every stamp it collected."
            : face.coupon
              ? "The coupon lives in Apple Wallet on iPhone or Google Wallet on Android. Show it once at the counter. There is nothing to install."
              : "The card lives in Apple Wallet on iPhone or Google Wallet on Android. There is nothing to install, and you can delete it at any time."}
        </p>
      </main>
    </div>
  );
}
