import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import CopyLink from "@/components/CopyLink";
import DeleteCard from "@/components/DeleteCard";
import MarketingPreference from "@/components/MarketingPreference";
import { isMarketingOptedIn } from "@/lib/marketing-consent";
import MemberCode from "@/components/MemberCode";
import ScratchMilestone from "@/components/ScratchMilestone";
import SpinButton from "@/components/SpinButton";
import { Badge } from "@/components/ui/Badge";
import { brand } from "@/lib/brand";
import { faceForCard } from "@/lib/cards/engine";
import { materialForShopColors } from "@/lib/cards/materials";
import { canScratch, scratchGivesBonus } from "@/lib/cards/scratch";
import { CODE_WINDOW_MS, codeFor, codeStep } from "@/lib/code";
import { offerForCard } from "@/lib/offers";
import { referralSummary } from "@/lib/referrals";
import { getCard } from "@/lib/repo";
import { baseUrlFrom } from "@/lib/request";
import { latestOpenInvite } from "@/lib/reviews";
import { getShop } from "@/lib/shops";
import { googleConfigured, googleLogoUrl } from "@/lib/wallet/google";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Your code · ${brand.name}`,
  robots: { index: false, follow: false },
};

export default async function CardCodePage({
  params,
}: {
  params: Promise<{ serial: string; token: string }>;
}) {
  const { serial, token } = await params;
  const card = await getCard(serial);

  if (!card || !card.code_token || !card.code_secret || card.code_token !== token) {
    notFound();
  }

  const now = Date.now();
  const step = codeStep(now);
  const face = faceForCard(card, now);

  const [referral, invite, offer, shop] = await Promise.all([
    referralSummary(card.serial),
    latestOpenInvite(card.serial, now),
    card.shop_id ? offerForCard(card.shop_id, card.serial, now) : Promise.resolve(null),
    card.shop_id ? getShop(card.shop_id) : Promise.resolve(null),
  ]);

  const baseUrl = baseUrlFrom(await headers());
  const cardUrl = `${baseUrl}/card/${encodeURIComponent(card.serial)}/${encodeURIComponent(token)}`;
  const qr = await QRCode.toString(cardUrl, {
    type: "svg",
    margin: 1,
    width: 320,
    color: { dark: "#111612", light: "#ffffff" },
  });
  const shareUrl =
    referral && referral.stamps > 0 ? `${baseUrl}/join/${card.content.shopSlug}?ref=${referral.code}` : "";

  const material = materialForShopColors(shop?.colors ?? card.content.colors, face.kind);
  const memberCode = card.member_code ?? card.content.memberCode;
  const googleReady =
    googleConfigured() &&
    Boolean(googleLogoUrl({ serial: card.serial, baseUrl, version: card.version }));
  const initials =
    card.content.shopName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "SP";

  return (
    <div className="min-h-screen bg-[var(--kept-surface)] text-[var(--kept-ink)]">
      <main className="mx-auto max-w-[430px] px-5 py-7">
        <header className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] text-[12px] font-extrabold"
              style={{ backgroundColor: material.accent, color: material.accentText }}
            >
              {initials}
            </span>
            <div className="min-w-0">
              <div className="truncate text-[16px] font-bold leading-tight">
                {card.content.shopName}
              </div>
              <div className="text-[12.5px] text-[var(--kept-ink-muted)]">Member pass</div>
            </div>
          </div>
          <Badge variant="neutral" className="font-mono">
            {memberCode}
          </Badge>
        </header>

        <div className="mt-5">
          <MemberCode
            url={`/api/cards/${encodeURIComponent(card.serial)}/code?token=${encodeURIComponent(token)}`}
            initialCode={codeFor(card.code_secret, card.serial, step)}
            initialEndsAt={(step + 1) * CODE_WINDOW_MS}
            initialServerMs={now}
            shopName={card.content.shopName}
            memberName={card.content.memberName}
            memberCode={memberCode}
            face={face}
            appleWalletUrl={`/api/passes/${card.serial}?token=${encodeURIComponent(token)}`}
            googleWalletUrl={
              googleReady
                ? `/api/wallet/google/${card.serial}?token=${encodeURIComponent(token)}`
                : undefined
            }
            cardBg={material.surface}
            cardFg={material.foreground}
            cardAccent={material.accent}
            cardAccentText={material.accentText}
            qrSvg={qr}
          />
        </div>

        <div className="mt-4 space-y-3">
          {face.kind === "spin" && face.ready && !face.prize ? (
            <SpinButton
              serial={card.serial}
              token={token}
              prizes={card.content.spinPrizes}
              accentColor={material.accent}
              bgColor={material.colors.background}
            />
          ) : null}

          {canScratch(card) ? (
            <ScratchMilestone
              serial={card.serial}
              token={token}
              shopName={card.content.shopName}
              reward={face.reward}
              visits={card.visits}
              eligibleForBonus={scratchGivesBonus(card)}
            />
          ) : null}

          {face.kind === "spin" && face.prize ? (
            <div className="rounded-[24px] border border-[#cfe9bf] bg-[var(--kept-green-soft)] p-5 text-center">
              <div className="text-[13px] font-bold text-[var(--kept-ink-muted)]">You won</div>
              <div className="mt-1 text-[24px] font-extrabold tracking-tight text-[var(--kept-ink)]">
                {face.prize}
              </div>
              <p className="mt-1.5 m-0 text-[13px] text-[var(--kept-ink-muted)]">
                Show this screen at the counter. The staff will hand it over.
              </p>
            </div>
          ) : null}

          {invite ? (
            <Link
              href={`/rate/${invite.id}/${invite.token}`}
              className="kept-btn kept-btn-primary kept-btn-lg w-full"
            >
              How was your visit? Rate it in 20 seconds →
            </Link>
          ) : null}

          {offer ? (
            <div className="rounded-[24px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-5 shadow-[var(--kept-shadow-sm)]">
              <div className="flex items-baseline justify-between gap-2">
                <Badge variant="green">Offer</Badge>
                <span className="font-mono text-[12px] text-[var(--kept-ink-muted)]">
                  Until{" "}
                  {new Date(offer.endsMs).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                  })}
                </span>
              </div>
              <div className="mt-2.5 text-[17px] font-bold text-[var(--kept-ink)]">
                {offer.title}
              </div>
              <p className="mt-1 text-[14px] leading-[20px] text-[var(--kept-ink-muted)]">
                {offer.details}
              </p>
              {offer.usedMs ? (
                <p className="mt-2 m-0 text-[13px] text-[var(--kept-ink-muted)]">
                  Used on this card. Ask the shop for the next one.
                </p>
              ) : (
                <p className="mt-2 m-0 text-[13px] font-semibold text-[var(--kept-success)]">
                  Show this card at the counter to use it.
                </p>
              )}
            </div>
          ) : null}

          {shareUrl ? (
            <div className="rounded-[24px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-5 shadow-[var(--kept-shadow-sm)]">
              <div className="text-[15px] font-bold text-[var(--kept-ink)]">Bring a friend</div>
              <p className="mt-1 text-[14px] leading-[20px] text-[var(--kept-ink-muted)]">
                A friend gets a stamp after their first visit. You get one too.
              </p>
              <CopyLink url={shareUrl} />
            </div>
          ) : null}

          <MarketingPreference
            serial={card.serial}
            token={token}
            shopName={card.content.shopName}
            initialOptedIn={isMarketingOptedIn(card)}
          />

          <DeleteCard serial={card.serial} token={token} />
        </div>

        <footer className="mt-6 text-center text-[13px] text-[var(--kept-ink-muted)]">
          {card.content.shopName} · Powered by {brand.name}
        </footer>
      </main>
    </div>
  );
}
