import { headers } from "next/headers";
import QRCode from "qrcode";
import PrintButton from "@/components/counter/PrintButton";
import PrintNav from "@/components/counter/PrintNav";
import CounterPageHeader from "@/components/counter/CounterPageHeader";
import { requireStaff } from "@/lib/auth";
import { pointsConfig } from "@/lib/points";
import { baseUrlFrom } from "@/lib/request";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export default async function TableTentPage() {
  await ensureSeed();
  const { shop } = await requireStaff();
  const joinUrl = `${baseUrlFrom(await headers())}/join/${shop.slug}?src=tent`;
  const points = shop.card_type === "points";
  const pointsSetup = pointsConfig(shop);
  const total = Math.max(1, points ? pointsSetup.rewardPoints : shop.stamps_needed);

  const qr = await QRCode.toString(joinUrl, {
    type: "svg",
    margin: 1,
    width: 520,
    color: { dark: shop.colors.background, light: "#F6F4EE" },
  });

  return (
    <>
      <div className="no-print">
        <CounterPageHeader
          eyebrow="Table tent"
          title="Table tent"
          description="Print two, fold each in half, and stand them back to back. A customer scans the code and joins."
        >
          <PrintButton label="Print table tent" />
        </CounterPageHeader>
        <div className="mt-4">
          <PrintNav />
        </div>
      </div>

      <div className="tent mx-auto mt-6 w-full max-w-[520px] rounded-[16px] bg-sheet p-7 text-shopink shadow-md">
        <div className="flex items-center justify-between border-b border-dashed border-shopink/20 pb-3 text-[9px] uppercase tracking-[0.2em] text-quiet">
          <span>Fold here to stand</span>
          <span>{shop.name}</span>
        </div>

        <div className="mt-5 flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-full" style={{ backgroundColor: shop.colors.accent }}>
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: shop.colors.background }} />
          </span>
          <span className="text-[10px] font-medium uppercase tracking-[0.24em] text-quiet">{shop.name}</span>
        </div>

        <h2 className="mt-5 text-[30px] leading-[1.03] font-semibold tracking-[-0.02em]">
          Get your
          <br />
          {points ? "points card" : "stamp card"}
        </h2>
        <p className="mt-2 text-[12.5px] text-quiet">One scan. One field. No app.</p>

        <div className="mt-5 flex items-center gap-5">
          <div className="w-[190px] max-w-[52%] shrink-0 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />

          <div className="min-w-0">
            <div className="rounded-xl p-3" style={{ backgroundColor: shop.colors.background }}>
              {points ? (
                <div className="text-[10px] text-white/80">{pointsSetup.pointsPerVisit} points each visit</div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {Array.from({ length: total }).map((_, index) => (
                    <span
                      key={index}
                      className="h-3 w-3 rounded-full"
                      style={{
                        background: index === 0 && shop.welcome_stamp ? shop.colors.accent : "transparent",
                        border: index === 0 && shop.welcome_stamp ? "none" : "1.5px solid rgba(255,255,255,0.25)",
                      }}
                    />
                  ))}
                </div>
              )}
              <div className="mt-3 text-[11px] text-white/80">{shop.reward}</div>
            </div>
            <p className="mt-2 text-[10.5px] leading-relaxed text-quiet">
              {points
                ? `${total} points for a reward.`
                : shop.welcome_stamp
                  ? "Your first stamp is on us."
                  : "Start your card today."}
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-shopink/10 pt-3 text-[9.5px] uppercase tracking-[0.18em] text-quiet">
          <span>Thank you</span>
          <span>Kept.</span>
        </div>
      </div>

      <p className="no-print mt-4 break-all text-center text-[12.5px] text-muted">
        Tent link: <span className="font-mono">{joinUrl}</span>
      </p>
    </>
  );
}
