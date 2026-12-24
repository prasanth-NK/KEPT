"use client";

import { useEffect, useRef } from "react";
import type { CardFace } from "@/lib/cards/engine";
import { prefersReducedMotion, Spring } from "@/lib/motion/spring";

type ShopColors = {
  background: string;
  foreground: string;
  accent: string;
};

const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const EASE_IN_OUT = "cubic-bezier(0.65, 0, 0.35, 1)";

type Props = {
  actionAt: number;
  shopName: string;
  memberName: string;
  memberCode: string;
  face: CardFace;
  colors: ShopColors;
  justStamped: boolean;
};

/**
 * Current-card wallet pass display on the counter with Spec §1 (Stamp landing)
 * and §2 (Reward ready) Web Animations API + Spring choreography.
 * Decorative overlays are strictly pointer-events: none.
 */
export default function CounterAnimatedCard({
  actionAt,
  shopName,
  memberName,
  memberCode,
  face,
  colors,
  justStamped,
}: Props) {
  const cardRef = useRef<HTMLDivElement>(null);
  const stampElRef = useRef<HTMLDivElement>(null);
  const slotRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const countOldRef = useRef<HTMLSpanElement>(null);
  const countNewRef = useRef<HTMLSpanElement>(null);
  const ringRef = useRef<HTMLSpanElement>(null);

  const initials =
    shopName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "SP";

  useEffect(() => {
    if (!justStamped || !face.dots || face.earned <= 0) return;

    const anims: Animation[] = [];
    const springs: Spring[] = [];
    const timers: number[] = [];

    if (prefersReducedMotion()) {
      if (cardRef.current) {
        anims.push(
          cardRef.current.animate([{ opacity: 0.4 }, { opacity: 1 }], {
            duration: 200,
            easing: EASE_OUT,
          }),
        );
      }
      return () => {
        anims.forEach((a) => a.cancel());
      };
    }

    const idx = Math.min(Math.max(face.earned - 1, 0), Math.max(face.total - 1, 0));
    const slotEl = slotRefs.current[idx];
    const stampEl = stampElRef.current;
    const cardEl = cardRef.current;

    if (slotEl && stampEl && cardEl) {
      const sr = slotEl.getBoundingClientRect();
      const cr = cardEl.getBoundingClientRect();
      stampEl.style.left = `${sr.left - cr.left + sr.width / 2}px`;
      stampEl.style.top = `${sr.top - cr.top + sr.height / 2}px`;

      let touched = false;
      let lifted = false;

      const apply = (v: number) => {
        stampEl.style.transform = `translate(-50%, calc(-50% + ${(-46 * v).toFixed(2)}px)) scale(${(1 + 0.55 * v).toFixed(3)})`;
        stampEl.style.opacity = String(Math.max(0, Math.min(1, (1 - v) * 3)));
      };

      apply(1);
      const sp = new Spring(1, { response: 0.2, damping: 1 }, (v) => {
        apply(v);
        if (!touched && v < 0.12) {
          touched = true;
          anims.push(
            slotEl.animate([{ transform: "scale(0.82)" }, { transform: "scale(1)" }], {
              duration: 220,
              easing: EASE_OUT,
            }),
          );
        }
        if (!lifted && v < 0.03) {
          lifted = true;
          timers.push(
            window.setTimeout(() => {
              anims.push(
                stampEl.animate(
                  [
                    { transform: "translate(-50%, -50%) scale(1)", opacity: 1 },
                    { transform: "translate(-50%, calc(-50% - 30px)) scale(1.25)", opacity: 0 },
                  ],
                  { duration: 170, easing: EASE_OUT, fill: "forwards" },
                ),
              );
            }, 40),
          );
        }
      });
      springs.push(sp);
      sp.to(0);
    }

    if (countOldRef.current && countNewRef.current) {
      const oldEl = countOldRef.current;
      const newEl = countNewRef.current;
      timers.push(
        window.setTimeout(() => {
          anims.push(
            oldEl.animate(
              [
                { transform: "translateY(0)", opacity: 1 },
                { opacity: 0, offset: 0.45 },
                { transform: "translateY(-100%)", opacity: 0 },
              ],
              { duration: 260, easing: EASE_OUT, fill: "forwards" },
            ),
            newEl.animate(
              [
                { transform: "translateY(100%)", opacity: 0 },
                { opacity: 0, offset: 0.4 },
                { transform: "translateY(0)", opacity: 1 },
              ],
              { duration: 260, easing: EASE_OUT, fill: "forwards" },
            ),
          );
        }, 230),
      );
    }

    if (face.ready && ringRef.current) {
      const ringEl = ringRef.current;
      timers.push(
        window.setTimeout(() => {
          anims.push(
            ringEl.animate(
              [
                { transform: "scale(0.8)", opacity: 0.7 },
                { transform: "scale(1.9)", opacity: 0 },
              ],
              { duration: 620, easing: EASE_OUT, fill: "forwards" },
            ),
          );
        }, 380),
      );
    }

    return () => {
      anims.forEach((a) => a.cancel());
      springs.forEach((s) => s.stop());
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [actionAt, face.dots, face.earned, face.ready, face.total, justStamped]);

  return (
    <div
      ref={cardRef}
      key={actionAt}
      className="relative overflow-hidden rounded-[22px] p-5 shadow-[var(--kept-shadow-card)]"
      style={{
        background: colors.background,
        color: colors.foreground,
      }}
    >
      {/* Header row */}
      <div className="relative flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2.5">
          <span
            className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] text-[12px] font-extrabold"
            style={{ background: colors.accent, color: colors.background }}
          >
            {initials}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[14px] font-bold leading-tight">{shopName}</span>
            <span className="block truncate text-[12px] opacity-75">{face.label}</span>
          </span>
        </span>
        <span
          className="shrink-0 rounded-full border px-2.5 py-1 font-mono text-[12px] font-semibold"
          style={{ borderColor: "color-mix(in srgb, currentColor 24%, transparent)" }}
        >
          {memberCode}
        </span>
      </div>

      {/* Member & metric */}
      <div className="relative mt-5 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-medium opacity-70">Member</div>
          <div className="truncate text-[22px] font-extrabold leading-tight tracking-tight">
            {memberName}
          </div>
        </div>
        {!face.coupon ? (
          <div className="shrink-0 text-right">
            <div className="flex items-baseline justify-end gap-1 leading-none">
              {justStamped && face.dots && face.earned > 0 ? (
                <span className="relative inline-block min-w-[20px] overflow-hidden text-right text-[28px] font-extrabold tabular-nums">
                  <span ref={countOldRef} className="inline-block" style={{ opacity: 0 }}>
                    {face.earned - 1}
                  </span>
                  <span
                    ref={countNewRef}
                    className="absolute inset-0 inline-block text-right"
                  >
                    {face.value}
                  </span>
                </span>
              ) : (
                <span className="text-[28px] font-extrabold tabular-nums">{face.value}</span>
              )}
              {face.target ? (
                <span className="text-[14px] font-medium opacity-75">{face.target}</span>
              ) : null}
            </div>
            <div className="mt-1 text-[12px] font-semibold opacity-85">
              {face.ready ? "Reward ready" : face.toGo}
            </div>
          </div>
        ) : null}
      </div>

      {face.coupon ? (
        <div className="relative mt-4">
          <span
            className="inline-block rounded-full px-3 py-1 text-[12px] font-bold"
            style={{ background: colors.accent, color: colors.background }}
          >
            {face.status}
          </span>
          <div className="mt-2.5 text-[20px] font-bold leading-snug">{face.reward}</div>
          <p className="mt-1 m-0 text-[13px] opacity-75">{face.details}</p>
        </div>
      ) : (
        <div className="relative mt-4">
          {face.dots ? (
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: face.total }).map((_, index) => {
                const filled = index < face.earned;
                const isLast = index === face.total - 1;
                return (
                  <span
                    key={index}
                    ref={(el) => {
                      slotRefs.current[index] = el;
                    }}
                    className="relative grid h-8 w-8 place-items-center rounded-full text-[12px] font-bold"
                    style={
                      filled
                        ? { background: colors.accent, color: colors.background }
                        : {
                            border: isLast
                              ? "1.5px dashed color-mix(in srgb, currentColor 35%, transparent)"
                              : "1.5px solid color-mix(in srgb, currentColor 28%, transparent)",
                            color: "color-mix(in srgb, currentColor 70%, transparent)",
                          }
                    }
                  >
                    {isLast ? (
                      <span
                        ref={ringRef}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-full border-2 opacity-0"
                        style={{ borderColor: colors.accent }}
                      />
                    ) : null}
                    {filled ? "✓" : isLast ? "★" : index + 1}
                  </span>
                );
              })}
            </div>
          ) : null}

          <div className="mt-3.5 text-[13.5px]">
            <span className="opacity-70">Reward · </span>
            <strong className="font-semibold">{face.reward}</strong>
          </div>
          {face.details ? <p className="mt-1 m-0 text-[12px] opacity-70">{face.details}</p> : null}
        </div>
      )}

      {/* Rubber stamp overlay for animation #1 & #2 */}
      <div
        ref={stampElRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 z-20 grid h-11 w-11 place-items-center rounded-full border-2 border-white/60 text-[16px] font-extrabold shadow-[0_8px_18px_rgba(0,0,0,0.35)]"
        style={{
          background: colors.accent,
          color: colors.background,
          opacity: 0,
        }}
      >
        ✓
      </div>
    </div>
  );
}

/**
 * Reward-ready amber/oat banner with spec §2 rise-and-fade + 700ms sheen sweep.
 */
export function CounterRewardBanner({
  actionAt,
  message,
  reward,
  justTriggered,
}: {
  actionAt: number;
  message: string;
  reward: string;
  justTriggered: boolean;
}) {
  const bannerRef = useRef<HTMLDivElement>(null);
  const sheenRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!justTriggered) return;
    if (prefersReducedMotion()) {
      const a = bannerRef.current?.animate([{ opacity: 0.4 }, { opacity: 1 }], {
        duration: 200,
        easing: EASE_OUT,
      });
      return () => a?.cancel();
    }
    const a1 = bannerRef.current?.animate(
      [
        { transform: "translateY(8px)", opacity: 0 },
        { transform: "translateY(0)", opacity: 1 },
      ],
      { duration: 360, easing: EASE_OUT, delay: 60, fill: "both" },
    );
    const a2 = sheenRef.current?.animate(
      [
        { transform: "translateX(-110%)", opacity: 0 },
        { transform: "translateX(60%)", opacity: 0.55, offset: 0.4 },
        { transform: "translateX(260%)", opacity: 0 },
      ],
      { duration: 700, easing: EASE_IN_OUT, delay: 260, fill: "both" },
    );
    return () => {
      a1?.cancel();
      a2?.cancel();
    };
  }, [actionAt, justTriggered]);

  return (
    <div
      ref={bannerRef}
      role="status"
      className="relative mt-3 flex items-center gap-3 overflow-hidden rounded-[16px] bg-[#E8D3AE] px-4 py-3.5 text-[#3B2A20]"
    >
      <span
        ref={sheenRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-2/5 opacity-0"
        style={{
          background:
            "linear-gradient(100deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.55) 50%, rgba(255,255,255,0) 100%)",
        }}
      />
      <span
        aria-hidden="true"
        className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#3B2A20] text-[15px] text-[#E8D3AE]"
      >
        ★
      </span>
      <div className="min-w-0">
        <div className="text-[15px] font-extrabold leading-tight">
          Reward ready. Hand it over, then redeem it.
        </div>
        <div className="mt-0.5 text-[13.5px] opacity-85">
          {reward} · {message}
        </div>
      </div>
    </div>
  );
}
