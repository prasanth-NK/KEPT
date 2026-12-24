import type { ReactNode } from "react";

export type WalletCardKind =
  | "stamps"
  | "spin"
  | "points"
  | "levels"
  | "membership"
  | "pack"
  | "coupon";

export type WalletCardPreviewProps = {
  shopName: string;
  location?: string;
  initials: string;
  background: string;
  foreground?: string;
  accent: string;
  accentForeground?: string;
  muted?: string;
  isLight?: boolean;
  kind: WalletCardKind;
  kindLabel?: string;
  metricValue: string;
  rewardLabel?: string;
  rewardText: string;
  memberName: string;
  memberCode?: string;
  stampsEarned?: number;
  stampsTotal?: number;
  pointsEarned?: number;
  pointsGoal?: number;
  visitsLeft?: number;
  validNote?: string;
  levels?: string[];
  activeLevelIndex?: number;
  couponHeadline?: string;
  couponNote?: string;
  qrSlot?: ReactNode;
  className?: string;
};

/**
 * Deterministic decorative QR matrix for card illustrations when a real
 * encoded customer pass QR is not passed via qrSlot.
 */
function SampleQrSvg({ code }: { code: string }) {
  const cells: Array<{ x: number; y: number }> = [];
  const size = 15;
  const inFinder = (x: number, y: number) =>
    (x < 5 && y < 5) || (x >= size - 5 && y < 5) || (x < 5 && y >= size - 5);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (inFinder(x, y)) continue;
      const hash = (x * 31 + y * 17 + (code.charCodeAt((x + y) % Math.max(code.length, 1)) || 65)) % 7;
      if (hash < 3) cells.push({ x, y });
    }
  }

  return (
    <svg viewBox="0 0 15 15" className="h-[68px] w-[68px] text-[var(--kept-ink)]" aria-hidden="true">
      <rect x="0" y="0" width="5" height="5" fill="none" stroke="currentColor" strokeWidth="1" />
      <rect x="1.5" y="1.5" width="2" height="2" fill="currentColor" />
      <rect x="10" y="0" width="5" height="5" fill="none" stroke="currentColor" strokeWidth="1" />
      <rect x="11.5" y="1.5" width="2" height="2" fill="currentColor" />
      <rect x="0" y="10" width="5" height="5" fill="none" stroke="currentColor" strokeWidth="1" />
      <rect x="1.5" y="11.5" width="2" height="2" fill="currentColor" />
      {cells.map((c) => (
        <rect key={`${c.x}-${c.y}`} x={c.x} y={c.y} width="0.9" height="0.9" fill="currentColor" />
      ))}
    </svg>
  );
}

/**
 * Shared wallet loyalty card visual used across marketing previews, shop design
 * previews, counter cards, and customer web passes. Always uses the shop's own
 * colours rather than Kept's brand green.
 */
export function WalletCardPreview({
  shopName,
  location,
  initials,
  background,
  foreground = "#fbf6ec",
  accent,
  accentForeground = "#111612",
  muted,
  isLight = false,
  kind,
  kindLabel,
  metricValue,
  rewardLabel = "Reward",
  rewardText,
  memberName,
  memberCode = "K4M8TA",
  stampsEarned = 5,
  stampsTotal = 8,
  pointsEarned = 40,
  pointsGoal = 60,
  visitsLeft = 2,
  validNote = "This month",
  levels = ["Regular", "Silver", "Gold"],
  activeLevelIndex = 0,
  couponHeadline = "Ready to use",
  couponNote = "Once only",
  qrSlot,
  className = "",
}: WalletCardPreviewProps) {
  const label =
    kindLabel ??
    ({
      stamps: "Stamps",
      spin: "Stamps",
      points: "Points",
      levels: "Levels",
      membership: "Visits left",
      pack: "Visits left",
      coupon: "Coupon",
    }[kind] || "Stamps");

  const secondaryColor = muted || (isLight ? "rgba(17, 22, 18, 0.72)" : "rgba(255, 255, 255, 0.72)");
  const subtleStroke = isLight ? "rgba(17, 22, 18, 0.22)" : "rgba(255, 255, 255, 0.22)";
  const trackFill = isLight ? "rgba(17, 22, 18, 0.12)" : "rgba(255, 255, 255, 0.18)";
  const dividerColor = isLight ? "rgba(17, 22, 18, 0.14)" : "rgba(255, 255, 255, 0.15)";

  return (
    <div
      className={`rounded-[22px] p-5 shadow-[var(--kept-shadow-card)] ${className}`.trim()}
      style={{ background, color: foreground }}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] text-[12px] font-extrabold tracking-tight"
            style={{ backgroundColor: accent, color: accentForeground }}
          >
            {initials}
          </div>
          <div className="min-w-0">
            <div className="truncate text-[14px] font-bold leading-tight">{shopName}</div>
            {location ? (
              <div className="truncate text-[12px] leading-tight" style={{ color: secondaryColor }}>
                {location}
              </div>
            ) : null}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[11px] font-medium" style={{ color: secondaryColor }}>
            {label}
          </div>
          <div className="text-[19px] font-extrabold leading-tight tracking-tight">{metricValue}</div>
        </div>
      </div>

      {/* Main progress / state */}
      <div className="my-5">
        {kind === "stamps" || kind === "spin" ? (
          <div className="grid grid-cols-4 gap-2">
            {Array.from({ length: stampsTotal }, (_, idx) => {
              const filled = idx < stampsEarned;
              const isLast = idx === stampsTotal - 1;
              return (
                <div
                  key={idx}
                  className="grid h-9 place-items-center rounded-full text-[12px] font-bold"
                  style={
                    filled
                      ? { backgroundColor: accent, color: accentForeground }
                      : {
                          border: `1.5px solid ${subtleStroke}`,
                          color: secondaryColor,
                        }
                  }
                >
                  {filled ? "✓" : isLast ? "★" : idx + 1}
                </div>
              );
            })}
          </div>
        ) : kind === "points" ? (
          <div>
            <div className="text-[28px] font-extrabold leading-none tracking-tight">
              {pointsEarned}{" "}
              <span className="text-[13px] font-medium" style={{ color: secondaryColor }}>
                of {pointsGoal} points
              </span>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full" style={{ backgroundColor: trackFill }}>
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.min(100, Math.round((pointsEarned / Math.max(pointsGoal, 1)) * 100))}%`,
                  backgroundColor: accent,
                }}
              />
            </div>
          </div>
        ) : kind === "levels" ? (
          <div className="grid grid-cols-3 gap-1.5">
            {levels.map((lvl, idx) => {
              const active = idx === activeLevelIndex;
              return (
                <div
                  key={lvl}
                  className="rounded-[10px] py-2 text-center text-[12px] font-bold"
                  style={
                    active
                      ? { backgroundColor: accent, color: accentForeground }
                      : { backgroundColor: trackFill, color: foreground }
                  }
                >
                  {lvl}
                </div>
              );
            })}
          </div>
        ) : kind === "coupon" ? (
          <div>
            <div className="text-[12px] font-medium" style={{ color: secondaryColor }}>
              Coupon
            </div>
            <div className="mt-0.5 text-[24px] font-extrabold leading-tight tracking-tight">
              {couponHeadline}
            </div>
            <div className="mt-0.5 text-[12px]" style={{ color: secondaryColor }}>
              {couponNote}
            </div>
          </div>
        ) : (
          <div>
            <div className="text-[12px] font-medium" style={{ color: secondaryColor }}>
              Visits left
            </div>
            <div className="mt-0.5 text-[26px] font-extrabold leading-none tracking-tight">
              {kind === "membership" ? `${visitsLeft} of ${visitsLeft}` : `${visitsLeft}`}
            </div>
            <div className="mt-1 text-[12px]" style={{ color: secondaryColor }}>
              {validNote}
            </div>
          </div>
        )}
      </div>

      {/* Reward & member */}
      <div
        className="flex items-end justify-between gap-3 pt-3.5 text-[12px]"
        style={{ borderTop: `1px solid ${dividerColor}` }}
      >
        <div className="min-w-0">
          <div style={{ color: secondaryColor }}>{rewardLabel}</div>
          <div className="truncate font-semibold">{rewardText}</div>
        </div>
        <div className="shrink-0 text-right">
          <div style={{ color: secondaryColor }}>Member</div>
          <div className="font-semibold">{memberName}</div>
        </div>
      </div>

      {/* QR box */}
      <div className="mt-4 flex justify-center">
        <div className="inline-flex flex-col items-center gap-1 rounded-[12px] bg-white p-2.5 shadow-[var(--kept-shadow-sm)]">
          {qrSlot ?? <SampleQrSvg code={memberCode} />}
          <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[var(--kept-ink)]">
            {memberCode}
          </span>
        </div>
      </div>
    </div>
  );
}
