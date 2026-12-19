import { headers } from "next/headers";
import QRCode from "qrcode";
import CopyLink from "@/components/CopyLink";
import PrintNav from "@/components/counter/PrintNav";
import CounterPageHeader from "@/components/counter/CounterPageHeader";
import { requireStaff } from "@/lib/auth";
import { pointsConfig } from "@/lib/points";
import { baseUrlFrom } from "@/lib/request";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export default async function StoryPage() {
  await ensureSeed();
  const { shop } = await requireStaff();
  const joinUrl = `${baseUrlFrom(await headers())}/join/${shop.slug}?src=story`;
  const points = shop.card_type === "points";
  const pointsSetup = pointsConfig(shop);

  const qr = await QRCode.toString(joinUrl, {
    type: "svg",
    margin: 1,
    width: 420,
    color: { dark: shop.colors.background, light: "#FFFFFF" },
  });

  return (
    <>
      <div className="no-print">
        <CounterPageHeader
          eyebrow="Story"
          title="Instagram story"
          description="Screenshot the card below and post it as a story. The link under it carries the story tag, so joins show up on the dashboard."
        >
          <span className="rounded-full border border-shopink/15 bg-bg px-4 py-2.5 text-[12.5px] text-muted">
            9:16 · 1080 × 1920
          </span>
        </CounterPageHeader>
        <div className="mt-4">
          <PrintNav />
        </div>
      </div>

      <div
        className="story mx-auto mt-6 aspect-[9/16] w-full max-w-[340px] overflow-hidden rounded-[28px] p-6 shadow-[0_30px_70px_-40px_rgba(0,0,0,0.9)]"
        style={{ background: shop.colors.background, color: shop.colors.foreground }}
      >
        <div className="flex items-center justify-between text-[9px] uppercase tracking-[0.2em] opacity-70">
          <span>{shop.name}</span>
          <span>Member card</span>
        </div>

        <div className="mt-10 text-[32px] leading-[1.02] font-semibold tracking-[-0.02em]">
          One scan.
          <br />
          One {points ? "points" : "stamp"}
          <br />
          card.
        </div>
        <p className="mt-3 text-[11.5px] leading-relaxed opacity-60">No app. No account. Type a name and it is in your Wallet.</p>

        <div className="mx-auto mt-8 w-[190px] max-w-full rounded-2xl bg-white p-3 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />

        <div className="mt-7 border-t pt-4" style={{ borderColor: "color-mix(in srgb, currentColor 16%, transparent)" }}>
          <div className="text-[9px] uppercase tracking-[0.18em] opacity-70">Reward</div>
          <div className="mt-1 text-[14px]">{shop.reward}</div>
          <div className="mt-2 text-[10px] opacity-70">
            {points
              ? `${pointsSetup.pointsPerVisit} points each visit · ${pointsSetup.rewardPoints} points for a reward`
              : `${shop.stamps_needed} stamps${shop.welcome_stamp ? " · your first stamp is on us" : ""}`}
          </div>
        </div>
      </div>

      <div className="no-print mx-auto mt-5 w-full max-w-[520px] rounded-[24px] bg-surface p-6">
        <div className="text-[10.5px] uppercase tracking-[0.2em] text-muted">Story link</div>
        <CopyLink url={joinUrl} />
        <p className="mt-2 text-[13px] leading-relaxed text-muted">
          Put this link in the story sticker. A scan of the card uses the same tag.
        </p>
      </div>

      <p className="no-print mt-4 break-all text-center text-[12.5px] text-muted">
        Story link: <span className="font-mono">{joinUrl}</span>
      </p>
    </>
  );
}
