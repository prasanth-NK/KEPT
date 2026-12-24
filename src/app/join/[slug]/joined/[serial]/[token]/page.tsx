import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import WalletPassFrame from "@/components/WalletPassFrame";
import { faceForCard } from "@/lib/cards/engine";
import { materialForShopColors } from "@/lib/cards/materials";
import { loadSigner } from "@/lib/pass/certs";
import { getCard } from "@/lib/repo";
import { baseUrlFrom } from "@/lib/request";
import { ensureSeed } from "@/lib/seed";
import { getShop } from "@/lib/shops";
import { googleConfigured, googleLogoUrl } from "@/lib/wallet/google";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your card · Kept",
  robots: { index: false, follow: false },
};

export default async function JoinedPage({
  params,
}: {
  params: Promise<{ slug: string; serial: string; token: string }>;
}) {
  await ensureSeed();
  const { slug, serial, token } = await params;
  const card = await getCard(serial);

  if (!card || !card.shop_id || !card.code_token || card.code_token !== token) notFound();
  const shop = await getShop(card.shop_id);
  if (!shop || shop.slug !== slug) notFound();

  const baseUrl = baseUrlFrom(await headers());
  const googleReady =
    googleConfigured() &&
    Boolean(googleLogoUrl({ serial: card.serial, baseUrl, version: card.version }));
  const face = faceForCard(card);
  const material = materialForShopColors(shop.colors, face.kind);
  const mode = loadSigner().mode;
  const memberCode = card.member_code ?? card.content.memberCode;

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
          <span className="inline-flex items-center gap-1.5 rounded-full border border-shopink/15 bg-sheet px-3 py-1 font-mono text-[9.5px] uppercase tracking-[0.16em] text-shopink">
            <span className="h-1.5 w-1.5 rounded-full bg-lime" aria-hidden="true" />
            Joined
          </span>
        </header>

        <h1 className="mt-7 font-display text-[32px] font-medium leading-[1.04] tracking-[-0.04em]">
          You&apos;re in, {card.content.memberName}.
        </h1>
        <p className="mt-2 text-[14px] leading-relaxed text-quiet">
          {face.coupon
            ? "Your coupon is ready. Add it to your phone now."
            : face.kind === "points"
              ? "Your points card is ready. Add it to your phone now."
              : face.kind === "prepaid"
                ? "Your card is ready. Ask the staff to top it up at the counter."
                : face.kind === "membership"
                  ? "Your card is ready. Ask the staff to start your membership."
                  : face.kind === "pack"
                    ? "Your card is ready. Ask the staff to sell you a visit pack."
                    : shop.welcome_stamp && face.kind === "stamps"
                      ? "Your first stamp is on the card. Add it to your phone now."
                      : "Add the card to your phone now. The next visit is waiting."}
        </p>

        <div className="mt-5">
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
            memberCode={memberCode}
            material={material}
          />
          <div className="mt-2 text-right font-mono text-[10.5px] text-quiet">
            Card code: <span data-testid="joined-member-code" className="font-semibold text-shopink">{memberCode}</span>
          </div>
        </div>

        <div className="mt-6 space-y-2.5">
          <a
            href={`/api/passes/${card.serial}?token=${encodeURIComponent(token)}`}
            className="press block rounded-full bg-lime px-4 py-3.5 text-center text-[14px] font-semibold text-shopink transition hover:bg-accent-hover"
          >
            Add to Apple Wallet
          </a>

          {googleReady ? (
            <a
              href={`/api/wallet/google/${card.serial}?token=${encodeURIComponent(token)}`}
              className="press block rounded-full border border-shopink/20 bg-sheet px-4 py-3.5 text-center text-[14px] font-medium text-shopink transition hover:border-shopink/45"
            >
              Add to Google Wallet
            </a>
          ) : (
            <p className="rounded-[18px] border border-shopink/14 bg-sheet px-4 py-3 text-center text-[12px] leading-relaxed text-quiet">
              Google Wallet is not switched on for this shop yet. Use the Apple Wallet button on iPhone.
            </p>
          )}

          <a
            href={`/card/${card.serial}/${token}`}
            className="press block rounded-full bg-shopink px-4 py-3.5 text-center text-[14px] font-semibold text-wall transition hover:bg-shopink/90"
          >
            Open my live code
          </a>
        </div>

        <p className="mt-5 text-[13px] leading-[19px] text-[var(--kept-ink-muted)]">
          {face.coupon
            ? "Show the code at the counter. The coupon works once. You can also open it from the back of the card in Wallet."
            : face.kind === "points"
              ? "The code changes every 20 seconds. Show it at the counter to add points. You can also open it from the back of the card in Wallet."
              : "The code changes every 20 seconds. Show it at the counter. You can also open it from the back of the card in Wallet."}
        </p>

        {loadSigner().mode === "dev" ? (
          <p className="mt-6 border-t border-[var(--kept-border)] pt-3 text-[12px] leading-relaxed text-[var(--kept-ink-muted)]">
            Demo note: this pass uses a test certificate. An iPhone installs it after the shop
            adds its Apple Pass Type ID certificate.
          </p>
        ) : null}
      </main>
    </div>
  );
}
