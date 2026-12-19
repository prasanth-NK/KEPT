import { headers } from "next/headers";
import QRCode from "qrcode";
import PrintButton from "@/components/counter/PrintButton";
import PrintNav from "@/components/counter/PrintNav";
import ShareButton from "@/components/counter/ShareButton";
import CounterPageHeader from "@/components/counter/CounterPageHeader";
import { requireStaff } from "@/lib/auth";
import { brand } from "@/lib/brand";
import { pointsConfig } from "@/lib/points";
import { baseUrlFrom } from "@/lib/request";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export default async function PosterPage() {
  await ensureSeed();
  const { shop } = await requireStaff();
  const base = baseUrlFrom(await headers());
  const joinUrl = `${base}/join/${shop.slug}?src=poster`;
  const nfcUrl = `${base}/join/${shop.slug}?src=nfc`;
  const points = shop.card_type === "points";
  const pointsSetup = pointsConfig(shop);
  const total = Math.max(1, points ? pointsSetup.rewardPoints : shop.stamps_needed);

  const qr = await QRCode.toString(joinUrl, {
    type: "svg",
    margin: 1,
    width: 720,
    color: { dark: shop.colors.background, light: "#F6F4EE" },
  });

  return (
    <>
      <div className="no-print">
        <CounterPageHeader
          eyebrow="Poster"
          title="Poster"
          description="Put this on the counter. A customer scans it, types a name, and the card is in their Wallet."
        >
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/counter/poster.pdf"
              download="kept-poster.pdf"
              className="rounded-full border border-line bg-surface px-4 py-2 text-[12.5px] font-medium text-shopink transition hover:border-shopink/30"
            >
              Download PDF
            </a>
            <PrintButton />
          </div>
        </CounterPageHeader>
        <div className="mt-4">
          <PrintNav />
        </div>
      </div>

      <div className="poster mx-auto mt-6 w-full max-w-[600px] rounded-[16px] bg-sheet p-8 text-shopink shadow-md">
        <div className="flex items-center gap-2.5">
          <span
            className="grid h-9 w-9 place-items-center rounded-full"
            style={{ backgroundColor: shop.colors.accent }}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: shop.colors.background }} />
          </span>
          <span className="text-[10px] font-medium uppercase tracking-[0.26em] text-quiet">{shop.name}</span>
        </div>

        <h2 className="mt-7 text-[38px] leading-[1.03] font-semibold tracking-[-0.02em]">
          Get your
          <br />
          {points ? "points card" : "stamp card"}
        </h2>
        <p className="mt-2 text-[14px] text-quiet">No app. Scan, type your name, done.</p>

        <div className="mt-6 rounded-2xl p-5" style={{ backgroundColor: shop.colors.background }}>
          {points ? (
            <div className="text-[13px] text-white/80">{pointsSetup.pointsPerVisit} points each visit</div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {Array.from({ length: total }).map((_, index) => (
                <span
                  key={index}
                  className="h-4 w-4 rounded-full"
                  style={{
                    background: index === 0 && shop.welcome_stamp ? shop.colors.accent : "transparent",
                    border: index === 0 && shop.welcome_stamp ? "none" : "1.5px solid rgba(255,255,255,0.25)",
                  }}
                />
              ))}
            </div>
          )}
          <div className="mt-4 flex items-baseline justify-between gap-3">
            <span className="text-[13px] text-white/80">{shop.reward}</span>
            <span className="text-[10px] uppercase tracking-[0.18em] text-white/70">
              {total} {points ? "points" : "stamps"}
            </span>
          </div>
        </div>

        <div className="mt-6 flex flex-col items-center text-center">
          <div
            className="w-[240px] max-w-full [&_svg]:h-auto [&_svg]:w-full"
            dangerouslySetInnerHTML={{ __html: qr }}
          />
          <div className="mt-4 text-[18px] font-semibold leading-snug">Point your phone camera here</div>
          <p className="mx-auto mt-1.5 max-w-[36ch] text-[12px] leading-relaxed text-quiet">
            Your card goes into Apple Wallet or Google Wallet. You can delete it any time.
          </p>
          <div className="mt-3 inline-flex rounded-full bg-lime px-3.5 py-1.5 text-[10.5px] font-medium text-shopink">
            One scan to join
          </div>
        </div>

        <div className="mt-7 flex items-center justify-between border-t border-shopink/10 pt-3 text-[10.5px] uppercase tracking-[0.18em] text-quiet">
          <span>{shop.name}</span>
          <span>{brand.name}</span>
        </div>
      </div>

      <p className="no-print mt-4 break-all text-center text-[12.5px] text-muted">
        Poster link: <span className="font-mono">{joinUrl}</span>
      </p>

      <div className="no-print mx-auto mt-6 flex w-full max-w-[600px] flex-wrap items-center justify-between gap-3 rounded-[20px] border border-shopink/12 bg-surface px-5 py-4">
        <div className="min-w-0">
          <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
            NFC tap stand URL
          </div>
          <p className="mt-1 truncate font-mono text-[12px] text-shopink">{nfcUrl}</p>
        </div>
        <ShareButton url={nfcUrl} />
      </div>
    </>
  );
}
