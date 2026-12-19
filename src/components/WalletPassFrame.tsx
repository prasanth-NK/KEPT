"use client";

import { useRef } from "react";
import type { CardKind } from "@/lib/cards/kind";
import type { CardMaterial } from "@/lib/cards/materials";
import { prefersReducedMotion } from "@/lib/motion/spring";

type Props = {
  kind: CardKind;
  shopName: string;
  label: string;
  value: string;
  target?: string;
  unit?: string;
  toGo?: string;
  rewardLabel?: string;
  reward: string;
  details?: string;
  earned?: number;
  total?: number;
  dots?: boolean;
  coupon?: boolean;
  status?: string;
  endsMs?: number;
  memberCode?: string;
  material: CardMaterial;
};

/**
 * Tactile elevated wallet pass specimen shared across /signup live preview,
 * customer join pages (/join/[slug]), and joined confirmations.
 */
export default function WalletPassFrame({
  kind,
  shopName,
  label,
  value,
  target = "",
  unit = "",
  toGo = "",
  rewardLabel = "Reward",
  reward,
  details = "",
  earned = 1,
  total = 8,
  dots = false,
  coupon = false,
  status = "Ready",
  endsMs = 0,
  memberCode = "",
  material,
}: Props) {
  const glareRef = useRef<HTMLDivElement | null>(null);

  const boxShadow = material.isLight
    ? "0 2px 6px rgba(20,20,16,0.08), 0 18px 36px -12px rgba(20,20,16,0.18), 0 38px 72px -20px rgba(20,20,16,0.22), inset 0 1px 0 rgba(255,255,255,0.9)"
    : "0 2px 6px rgba(0,0,0,0.32), 0 22px 44px -12px rgba(10,10,8,0.42), 0 42px 76px -22px rgba(10,10,8,0.46), inset 0 1px 0 rgba(255,255,255,0.22)";

  const ratio = Math.max(0.08, Math.min(1, earned / Math.max(1, total)));

  return (
    <div
      onPointerMove={(event) => {
        if (prefersReducedMotion()) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const px = (event.clientX - rect.left) / rect.width;
        const py = (event.clientY - rect.top) / rect.height;

        if (glareRef.current) {
          glareRef.current.style.opacity = "1";
          glareRef.current.style.background = material.isLight
            ? `radial-gradient(circle 220px at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, rgba(255,255,255,0.65), transparent 65%)`
            : `radial-gradient(circle 220px at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, rgba(255,255,255,0.18), transparent 65%)`;
        }
        event.currentTarget.style.transform = `perspective(1000px) rotateX(${(-(py - 0.5) * 5).toFixed(2)}deg) rotateY(${((px - 0.5) * 6).toFixed(2)}deg)`;
      }}
      onPointerLeave={(event) => {
        if (glareRef.current) glareRef.current.style.opacity = "0";
        event.currentTarget.style.transform = "";
      }}
      className="relative overflow-hidden rounded-[26px] p-6 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
      style={{
        background: material.surface,
        color: material.foreground,
        border: `1px solid ${material.rim}`,
        boxShadow,
      }}
    >
      {/* Micro-dot architectural surface texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage: material.isLight
            ? "radial-gradient(#14160F 0.75px, transparent 0.75px)"
            : "radial-gradient(#FFFFFF 0.75px, transparent 0.75px)",
          backgroundSize: "14px 14px",
        }}
      />

      <div
        ref={glareRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300"
      />

      {kind === "coupon" ? (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -left-2.5 top-[58%] z-20 h-5 w-5 rounded-full bg-wall shadow-[inset_-1px_0_2px_rgba(42,23,17,0.18)]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-2.5 top-[58%] z-20 h-5 w-5 rounded-full bg-wall shadow-[inset_1px_0_2px_rgba(42,23,17,0.18)]"
          />
        </>
      ) : null}

      {/* Header row */}
      <div className="relative z-10 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full shadow-sm"
            style={{ background: material.accent }}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: material.accentText }} />
          </span>
          <div className="min-w-0">
            <span className="block truncate text-[13.5px] font-semibold leading-tight tracking-[-0.01em]">
              {shopName}
            </span>
            <span
              className="mt-0.5 block truncate font-mono text-[8.5px] uppercase tracking-[0.14em]"
              style={{ color: material.muted }}
            >
              {material.finish}
            </span>
          </div>
        </div>
        <span
          className="shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.16em]"
          style={{ borderColor: material.rim, color: material.muted }}
        >
          {label}
        </span>
      </div>

      {/* Main status block */}
      {coupon ? (
        <div className="relative z-10 mt-5">
          <div className="inline-flex items-center gap-2">
            <span
              className="rounded-full px-2.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.14em]"
              style={{ background: material.accent, color: material.accentText }}
            >
              {status}
            </span>
            {toGo ? (
              <span className="text-[11px] font-medium" style={{ color: material.muted }}>
                {toGo}
              </span>
            ) : null}
          </div>
          <div className="mt-3 font-display text-[26px] font-medium leading-[1.12] tracking-[-0.03em]">
            {reward}
          </div>
          {details ? (
            <p className="mt-1.5 text-[12px] leading-relaxed" style={{ color: material.muted }}>
              {details}
            </p>
          ) : null}
          <div
            className="mt-5 flex items-end justify-between border-t pt-3.5"
            style={{ borderColor: material.track }}
          >
            <div>
              <div className="font-mono text-[8.5px] uppercase tracking-[0.18em]" style={{ color: material.muted }}>
                Valid until
              </div>
              <div className="mt-1 text-[12px] font-medium">
                {endsMs > 0
                  ? new Date(endsMs).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      timeZone: "UTC",
                    })
                  : "30 days from join"}
              </div>
            </div>
            <div className="text-right">
              <div className="font-mono text-[8.5px] uppercase tracking-[0.18em]" style={{ color: material.muted }}>
                {memberCode ? "Code" : "Use"}
              </div>
              <div className="mt-0.5 font-mono text-[11px] font-medium">
                {memberCode || "Once"}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="relative z-10 mt-5">
          <div className="flex items-baseline gap-2">
            <span className="font-display text-[36px] font-semibold leading-none tracking-[-0.04em] tabular-nums">
              {value}
            </span>
            {target || unit ? (
              <span className="text-[13px]" style={{ color: material.muted }}>
                {target} {unit}
              </span>
            ) : null}
          </div>

          {dots ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {Array.from({ length: total }).map((_, index) => {
                const filled = index < earned;
                return (
                  <span
                    key={index}
                    className="h-[20px] w-[20px] rounded-full transition-colors duration-300"
                    style={
                      filled
                        ? {
                            background: material.accent,
                            boxShadow: `0 2px 10px -2px ${material.accent}`,
                          }
                        : {
                            border: `1.5px solid ${material.track}`,
                            boxShadow: material.isLight
                              ? "inset 0 1px 2px rgba(20,20,16,0.1)"
                              : "inset 0 2px 4px rgba(0,0,0,0.45)",
                          }
                    }
                  />
                );
              })}
            </div>
          ) : (
            <div className="mt-4">
              <div
                className="h-[6px] w-full overflow-hidden rounded-full"
                style={{ background: material.track }}
              >
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.round(ratio * 100)}%`,
                    background: material.accent,
                  }}
                />
              </div>
              {toGo ? (
                <div className="mt-2 text-[11.5px] font-medium" style={{ color: material.muted }}>
                  {toGo}
                </div>
              ) : null}
            </div>
          )}

          {details ? (
            <p className="mt-2 text-[11.5px] leading-relaxed" style={{ color: material.muted }}>
              {details}
            </p>
          ) : null}

          <div
            className="mt-5 flex items-end justify-between border-t pt-3.5"
            style={{ borderColor: material.track }}
          >
            <div className="min-w-0">
              <div className="font-mono text-[8.5px] uppercase tracking-[0.18em]" style={{ color: material.muted }}>
                {rewardLabel}
              </div>
              <div className="mt-0.5 truncate text-[12.5px] font-medium">{reward}</div>
            </div>
            <div className="shrink-0 text-right">
              <div className="font-mono text-[8.5px] uppercase tracking-[0.18em]" style={{ color: material.muted }}>
                {memberCode ? "Card code" : "To go"}
              </div>
              <div className="mt-0.5 font-mono text-[11px] font-medium" style={{ color: material.muted }}>
                {memberCode || toGo || `${Math.max(0, total - earned)} left`}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
