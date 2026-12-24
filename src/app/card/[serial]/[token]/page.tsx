import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import CopyLink from "@/components/CopyLink";
import DeleteCard from "@/components/DeleteCard";
import MarketingPreference from "@/components/MarketingPreference";
import { isMarketingOptedIn } from "@/lib/marketing-consent";
import MemberCode from "@/components/MemberCode";
import ScratchMilestone from "@/components/ScratchMilestone";
import SpinButton from "@/components/SpinButton";
import { faceForCard } from "@/lib/cards/engine";
import { CODE_WINDOW_MS, codeFor, codeStep } from "@/lib/code";
import { offerForCard } from "@/lib/offers";
import { referralSummary } from "@/lib/referrals";
import { getCard } from "@/lib/repo";
import { baseUrlFrom } from "@/lib/request";
import { latestOpenInvite } from "@/lib/reviews";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your code · Kept.",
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

  const [referral, invite, offer] = await Promise.all([
    referralSummary(card.serial),
    latestOpenInvite(card.serial, now),
    card.shop_id ? offerForCard(card.shop_id, card.serial, now) : Promise.resolve(null),
  ]);
  const baseUrl = baseUrlFrom(await headers());
  const cardUrl = `${baseUrl}/card/${encodeURIComponent(card.serial)}/${encodeURIComponent(token)}`;
  const qr = await QRCode.toString(cardUrl, {
    type: "svg",
    margin: 1,
    width: 320,
    color: { dark: "#2c2e2a", light: "#ffffff" },
  });
  const shareUrl =
    referral && referral.stamps > 0 ? `${baseUrl}/join/${card.content.shopSlug}?ref=${referral.code}` : "";

  return (
    <div className="min-h-screen bg-wall text-shopink">
    <main className="mx-auto max-w-md px-5 py-8">
      <header className="mx-auto flex max-w-sm items-center justify-between">
        <span className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-full border border-shopink/15 bg-sheet shadow-sm">
            <span className="h-2.5 w-2.5 rounded-full bg-lime" />
          </span>
          <span className="font-display text-[15px] font-semibold tracking-[-0.02em]">{card.content.shopName}</span>
        </span>
        <span className="rounded-full border border-shopink/15 bg-sheet px-3 py-1 font-mono text-[9.5px] uppercase tracking-[0.16em] text-quiet">
          Member
        </span>
      </header>

      <div className="mt-7">
        <MemberCode
          url={`/api/cards/${encodeURIComponent(card.serial)}/code?token=${encodeURIComponent(token)}`}
          initialCode={codeFor(card.code_secret, card.serial, step)}
          initialEndsAt={(step + 1) * CODE_WINDOW_MS}
          initialServerMs={now}
          shopName={card.content.shopName}
          memberName={card.content.memberName}
          memberCode={card.member_code ?? card.content.memberCode}
          face={face}
        />
      </div>

      <div className="mx-auto mt-4 w-full max-w-sm rounded-[26px] border border-shopink/14 bg-sheet p-5 text-center shadow-[0_16px_38px_-26px_rgba(20,20,16,0.18)]">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
          Show this to staff to stamp
        </div>
        <div
          className="mx-auto mt-3.5 w-[184px] rounded-[16px] border border-shopink/10 bg-white p-2 [&_svg]:h-auto [&_svg]:w-full"
          aria-hidden="true"
          dangerouslySetInnerHTML={{ __html: qr }}
        />
        <p className="mt-3 text-[12px] leading-relaxed text-quiet">
          The counter camera reads it. You can still show the number above instead.
        </p>
      </div>

      <div className="mx-auto mt-4 w-full max-w-sm space-y-3">
        {face.kind === "spin" && face.ready && !face.prize ? (
          <SpinButton serial={card.serial} token={token} />
        ) : null}

        {card.visits >= 2 && !card.scratch_revealed_ms ? (
          <ScratchMilestone
            serial={card.serial}
            token={token}
            shopName={card.content.shopName}
            reward={face.reward}
            visits={card.visits}
            eligibleForBonus={(card.card_type === "stamps" || card.card_type === "spin") && face.earned < face.total}
          />
        ) : null}

        {face.kind === "spin" && face.prize ? (
          <div className="rounded-[24px] border border-lime bg-sheet p-5 text-center shadow-[0_14px_30px_-20px_rgba(20,20,16,0.2)]">
            <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-bottledeep">You won</div>
            <div className="mt-1 font-display text-[24px] font-medium leading-snug text-shopink">{face.prize}</div>
            <p className="mt-1.5 text-[12px] leading-relaxed text-quiet">
              Show this screen at the counter. The staff will hand it over.
            </p>
          </div>
        ) : null}

        {invite ? (
          <Link
            href={`/rate/${invite.id}/${invite.token}`}
            className="press block rounded-full bg-lime px-4 py-3.5 text-center text-[13px] font-semibold text-shopink transition hover:bg-accent-hover"
          >
            How was your visit? Rate it in 20 seconds →
          </Link>
        ) : null}

        {offer ? (
          <div className="rounded-[24px] border border-shopink/14 bg-sheet p-5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">Offer</span>
              <span className="font-mono text-[10.5px] text-muted">Until {new Date(offer.endsMs).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
            </div>
            <div className="mt-1.5 font-display text-[16px] font-medium leading-snug text-shopink">{offer.title}</div>
            <p className="mt-1 text-[12.5px] leading-relaxed text-quiet">{offer.details}</p>
            {offer.usedMs ? (
              <p className="mt-2 text-[11.5px] text-muted">Used on this card. Ask the shop for the next one.</p>
            ) : (
              <p className="mt-2 text-[11.5px] font-medium text-bottledeep">Show this card at the counter to use it.</p>
            )}
          </div>
        ) : null}

        {shareUrl ? (
          <div className="rounded-[24px] border border-shopink/14 bg-sheet p-5">
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">Bring a friend</div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-quiet">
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
    </main>
    </div>
  );
}
