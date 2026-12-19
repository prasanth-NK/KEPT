"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CardMaterial } from "@/lib/cards/materials";
import { Spring, prefersReducedMotion, project } from "@/lib/motion/spring";

export type { CardMaterial };

export type ChooserCard = {
  id: "stamps" | "spin" | "points" | "levels" | "prepaid" | "membership" | "pack" | "coupon";
  title: string;
  description: string;
  joinUrl: string;
  qrSvg: string;
  shopName: string;
  memberName: string;
  kindLabel: string;
  progress: string;
  headline: string;
  value: string;
  unit: string;
  toGo: string;
  rewardLabel: string;
  reward: string;
  material: CardMaterial;
  dots?: { earned: number; total: number };
  bar?: number;
  status?: string;
  detail?: string;
};

function Arrow({ back = false }: { back?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`h-5 w-5 ${back ? "" : "rotate-180"}`}
    >
      <path d="M19 12H5" />
      <path d="m11 18-6-6 6-6" />
    </svg>
  );
}

/**
 * Subtle bespoke signature emblem / tactile surface detail for each of the 8 card formats.
 */
function FormatSignature({ card, isActive }: { card: ChooserCard; isActive: boolean }) {
  const { id, material } = card;

  if (id === "spin") {
    return (
      <div className="relative flex items-center gap-3">
        <div className="relative h-12 w-12 shrink-0">
          <span
            aria-hidden="true"
            className="absolute left-1/2 -top-1 z-10 h-2 w-2 -translate-x-1/2 rotate-45"
            style={{ background: material.foreground }}
          />
          <div
            className={`h-full w-full rounded-full border transition-transform duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isActive ? "rotate-[65deg]" : ""
            }`}
            style={{
              borderColor: material.rim,
              background:
                "conic-gradient(#FF9E55 0 42%, #ECD06F 42% 68%, #F46D43 68% 88%, #FFF4E8 88% 100%)",
            }}
          />
          <span
            className="absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border"
            style={{ background: "#26120B", borderColor: material.foreground }}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {Array.from({ length: card.dots?.total ?? 8 }).map((_, i) => {
            const filled = i < (card.dots?.earned ?? 0);
            return (
              <span
                key={i}
                className="h-[15px] w-[15px] rounded-full"
                style={
                  filled
                    ? {
                        background: material.accent,
                        boxShadow: `0 0 10px -2px ${material.accent}`,
                      }
                    : {
                        border: `1.5px solid ${material.track}`,
                        boxShadow: "inset 0 1px 2px rgba(0,0,0,0.35)",
                      }
                }
              />
            );
          })}
        </div>
      </div>
    );
  }

  if (id === "levels") {
    return (
      <div className="flex items-end justify-between gap-2">
        <div className="flex items-end gap-2">
          {[14, 22, 30, 40].map((h, i) => (
            <span
              key={i}
              className="w-4 rounded-t-[4px] border transition-all duration-500"
              style={{
                height: h,
                borderColor: i < 2 ? material.accent : material.track,
                background: i < 2 ? material.accent : "transparent",
                opacity: i < 2 ? 1 : 0.45,
              }}
            />
          ))}
        </div>
        <span
          className="rounded-full border px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em]"
          style={{ borderColor: material.rim, color: material.accent }}
        >
          Gold at 12
        </span>
      </div>
    );
  }

  if (id === "prepaid") {
    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div
            className="grid h-7 w-10 grid-cols-2 gap-[1px] overflow-hidden rounded-[5px] border p-1"
            style={{ borderColor: material.rim, background: material.badgeBg }}
          >
            <span className="rounded-[1px]" style={{ border: `1px solid ${material.accent}` }} />
            <span className="rounded-[1px]" style={{ border: `1px solid ${material.accent}` }} />
            <span className="rounded-[1px]" style={{ border: `1px solid ${material.accent}` }} />
            <span className="rounded-[1px]" style={{ border: `1px solid ${material.accent}` }} />
          </div>
          <span
            className="rounded-full px-2.5 py-0.5 font-mono text-[8.5px] font-semibold uppercase tracking-[0.14em]"
            style={{ background: material.badgeBg, color: material.accent }}
          >
            +10% bonus
          </span>
        </div>
        <div
          className="h-[5px] w-full overflow-hidden rounded-full"
          style={{ background: material.track }}
        >
          <div
            className="h-full rounded-full"
            style={{
              width: "65%",
              background: material.accent,
              boxShadow: `0 0 12px ${material.accent}`,
            }}
          />
        </div>
      </div>
    );
  }

  if (id === "pack") {
    return (
      <div className="grid grid-cols-5 gap-1.5">
        {Array.from({ length: 10 }).map((_, i) => {
          const left = i < 7;
          return (
            <span
              key={i}
              className="h-4 rounded-[4px]"
              style={
                left
                  ? {
                      background: material.accent,
                      boxShadow: `0 2px 8px -2px rgba(168,184,255,0.45)`,
                    }
                  : {
                      border: `1px dashed ${material.track}`,
                      background: "transparent",
                    }
              }
            />
          );
        })}
      </div>
    );
  }

  if (id === "membership") {
    return (
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-1 flex-col gap-2">
          <div className="flex items-center gap-2">
            <span
              className="rounded-full px-2.5 py-0.5 font-mono text-[8.5px] font-semibold uppercase tracking-[0.14em]"
              style={{ background: material.accent, color: material.accentText }}
            >
              Active member
            </span>
            <span className="font-mono text-[9.5px]" style={{ color: material.muted }}>
              1 of 2 left
            </span>
          </div>
          <div
            className="h-[5px] w-full overflow-hidden rounded-full"
            style={{ background: material.track }}
          >
            <div className="h-full w-1/2 rounded-full" style={{ background: material.accent }} />
          </div>
        </div>
      </div>
    );
  }

  if (id === "coupon") {
    return (
      <div
        className="flex items-center justify-between gap-2 rounded-[12px] border border-dashed px-3 py-2"
        style={{ borderColor: material.accent, background: material.badgeBg }}
      >
        <span
          className="rounded-full px-2.5 py-0.5 font-mono text-[8.5px] font-semibold uppercase tracking-[0.14em]"
          style={{ background: material.accent, color: material.accentText }}
        >
          {card.status ?? "READY"}
        </span>
        <span className="font-mono text-[10px] font-medium" style={{ color: material.foreground }}>
          {card.detail}
        </span>
      </div>
    );
  }

  if (card.dots) {
    return (
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: card.dots.total }).map((_, index) => {
          const filled = index < card.dots!.earned;
          return (
            <span
              key={index}
              className="h-[20px] w-[20px] rounded-full transition-transform duration-300"
              style={
                filled
                  ? {
                      background: material.accent,
                      boxShadow: `0 2px 10px -1px ${material.accent}, inset 0 1px 0 rgba(255,255,255,0.45)`,
                    }
                  : {
                      border: `1.5px solid ${material.track}`,
                      boxShadow: "inset 0 2px 4px rgba(0,0,0,0.45)",
                    }
              }
            />
          );
        })}
      </div>
    );
  }

  return (
    <div
      className="h-[6px] w-full overflow-hidden rounded-full"
      style={{ background: material.track }}
    >
      <div
        className="h-full rounded-full transition-all duration-500"
        style={{
          width: `${Math.round(Math.max(0, Math.min(1, card.bar ?? 0.5)) * 100)}%`,
          background: material.accent,
        }}
      />
    </div>
  );
}

/**
 * Tactile Card Face with layered elevation shadows, solid opacity (no ghost bleed-through),
 * specular light foil layer, and pointer 3D response when centered.
 */
function CardPreview({
  card,
  isActive,
  dimRef,
}: {
  card: ChooserCard;
  isActive: boolean;
  dimRef?: (node: HTMLDivElement | null) => void;
}) {
  const { material } = card;
  const glareRef = useRef<HTMLDivElement | null>(null);
  const faceRef = useRef<HTMLDivElement | null>(null);

  // Elevation shadow hierarchy: active level-4 hero stack vs recessed background stack
  const boxShadow = isActive
    ? material.isLight
      ? "0 2px 6px rgba(20,20,16,0.08), 0 18px 36px -12px rgba(20,20,16,0.22), 0 44px 80px -22px rgba(20,20,16,0.26), inset 0 1px 0 rgba(255,255,255,0.9)"
      : "0 2px 6px rgba(0,0,0,0.35), 0 22px 44px -12px rgba(10,10,8,0.46), 0 46px 86px -22px rgba(10,10,8,0.5), inset 0 1px 0 rgba(255,255,255,0.22)"
    : "0 10px 24px -12px rgba(15,16,12,0.28), inset 0 1px 0 rgba(255,255,255,0.1)";

  return (
    <div
      ref={faceRef}
      onPointerMove={(event) => {
        if (!isActive || prefersReducedMotion()) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const px = (event.clientX - rect.left) / rect.width;
        const py = (event.clientY - rect.top) / rect.height;

        if (glareRef.current) {
          glareRef.current.style.opacity = "1";
          glareRef.current.style.background = material.isLight
            ? `radial-gradient(circle 220px at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, rgba(255,255,255,0.65), transparent 65%)`
            : `radial-gradient(circle 220px at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, rgba(255,255,255,0.18), transparent 65%)`;
        }
        event.currentTarget.style.transform = `perspective(1000px) rotateX(${(-(py - 0.5) * 6).toFixed(2)}deg) rotateY(${((px - 0.5) * 7).toFixed(2)}deg)`;
      }}
      onPointerLeave={(event) => {
        if (glareRef.current) glareRef.current.style.opacity = "0";
        event.currentTarget.style.transform = "";
      }}
      className="relative flex h-full flex-col overflow-hidden rounded-[28px] p-5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:p-6 lg:rounded-[32px]"
      style={{
        background: material.surface,
        color: material.foreground,
        border: `1px solid ${material.rim}`,
        boxShadow,
      }}
    >
      {/* Subtle architectural pattern texture for depth */}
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

      {/* Pointer specular foil layer */}
      <div
        ref={glareRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300"
      />

      {/* Coupon ticket notches */}
      {card.id === "coupon" ? (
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

      {/* Depth dimming veil over side cards so they recede smoothly WITHOUT bleed-through */}
      <div
        ref={dimRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-30 rounded-[inherit]"
        style={{ background: "#141410", opacity: 0 }}
      />

      {/* Top Row */}
      <div className="relative z-10 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full shadow-sm"
            style={{ background: material.accent }}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: material.accentText }} />
          </span>
          <div className="min-w-0">
            <span className="block truncate text-[13px] font-semibold leading-tight tracking-[-0.01em] lg:text-[14px]">
              {card.shopName}
            </span>
            <span
              className="mt-0.5 block truncate font-mono text-[8.5px] uppercase tracking-[0.14em]"
              style={{ color: material.muted }}
            >
              {material.finish}
            </span>
          </div>
        </div>

        <div className="shrink-0 text-right">
          <div
            className="font-mono text-[8px] uppercase tracking-[0.18em] lg:text-[8.5px]"
            style={{ color: material.muted }}
          >
            {card.kindLabel}
          </div>
          <div className="mt-0.5 font-display text-[14.5px] font-semibold tabular-nums lg:text-[16px]">
            {card.progress}
          </div>
        </div>
      </div>

      {/* Main Value Block */}
      <div className="relative z-10 mt-5">
        <div
          className="font-mono text-[8.5px] uppercase tracking-[0.18em] lg:text-[9px]"
          style={{ color: material.accent }}
        >
          {card.headline}
        </div>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className="font-display text-[36px] font-semibold leading-none tracking-[-0.04em] tabular-nums lg:text-[42px]">
            {card.value}
          </span>
          {card.unit ? (
            <span className="text-[12.5px] lg:text-[13.5px]" style={{ color: material.muted }}>
              {card.unit}
            </span>
          ) : null}
        </div>
        <div className="mt-1 text-[11px] font-medium lg:text-[12px]" style={{ color: material.muted }}>
          {card.toGo}
        </div>
      </div>

      {/* Format Signature Visual */}
      <div className="relative z-10 mt-4">
        <FormatSignature card={card} isActive={isActive} />
      </div>

      {/* Reward & Member Row */}
      <div className="relative z-10 mt-auto pt-4">
        <div
          className="flex items-end justify-between gap-3 border-t pt-3"
          style={{ borderColor: material.track }}
        >
          <div className="min-w-0">
            <div
              className="font-mono text-[7.5px] uppercase tracking-[0.16em] lg:text-[8px]"
              style={{ color: material.muted }}
            >
              {card.rewardLabel}
            </div>
            <div className="mt-0.5 truncate text-[11px] font-medium leading-snug lg:text-[12px]">
              {card.reward}
            </div>
          </div>
          <div className="shrink-0 text-right">
            <div
              className="font-mono text-[7.5px] uppercase tracking-[0.16em] lg:text-[8px]"
              style={{ color: material.muted }}
            >
              MEMBER
            </div>
            <div className="mt-0.5 text-[11px] font-medium lg:text-[12px]">{card.memberName}</div>
          </div>
        </div>
      </div>

      {/* Recessed Framed QR Dock */}
      <div className="relative z-10 mt-3.5 flex justify-center">
        <div
          className="flex items-center gap-3 rounded-[14px] border bg-white px-3 py-2 shadow-[0_6px_16px_-6px_rgba(0,0,0,0.3)]"
          style={{ borderColor: "rgba(20,20,16,0.08)" }}
        >
          <span
            className="block h-[74px] w-[74px] shrink-0 [&_svg]:h-full [&_svg]:w-full lg:h-[82px] lg:w-[82px]"
            dangerouslySetInnerHTML={{ __html: card.qrSvg }}
          />
          <div className="pr-1 text-left">
            <div className="font-mono text-[8px] font-semibold uppercase tracking-[0.16em] text-[#14160F]">
              Scan to join
            </div>
            <div className="mt-0.5 text-[10px] leading-tight text-[#595B52]">
              Live demo card
            </div>
            <div className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#F2EFE5] px-2 py-0.5 font-mono text-[7.5px] uppercase tracking-[0.12em] text-[#14160F]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#8ED462]" />
              Wallet ready
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CardChooser({ cards }: { cards: ChooserCard[] }) {
  const total = cards.length;
  const [active, setActive] = useState(0);

  const stackRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const dimRefs = useRef<Array<HTMLDivElement | null>>([]);
  const springRef = useRef<Spring | null>(null);
  const progressRef = useRef(0);
  const spreadRef = useRef(0);
  const shownRef = useRef(0);
  const draggingRef = useRef(false);
  const movedRef = useRef(false);
  const startXRef = useRef(0);
  const startProgressRef = useRef(0);
  const historyRef = useRef<Array<{ x: number; t: number }>>([]);

  const paint = useCallback(
    (value: number) => {
      const container = stackRef.current;
      const width = container ? container.clientWidth : 0;
      const spread = Math.min(310, Math.max(154, width * 0.215));
      spreadRef.current = spread;

      for (let index = 0; index < total; index += 1) {
        const el = cardRefs.current[index];
        if (!el) continue;
        let relative = index - value;
        relative = ((relative % total) + total) % total;
        if (relative > total / 2) relative -= total;

        const away = Math.abs(relative);
        const dropY = Math.min(away, 2) * 14;
        const scale = 1 - Math.min(away, 2) * 0.085;
        // Cards stay 100% OPAQUE within visible fan (away <= 1.8) so zero text bleed occurs!
        const visibleOpacity = away >= 2.1 ? 0 : away >= 1.65 ? Math.max(0, 1 - (away - 1.65) / 0.45) : 1;

        el.style.transform = `translate3d(calc(-50% + ${relative * spread}px), ${dropY}px, 0) rotate(${relative * 5.2}deg) scale(${scale})`;
        el.style.opacity = String(visibleOpacity);
        el.style.pointerEvents = away > 1.4 ? "none" : "auto";
        el.style.zIndex = String(100 - Math.round(away * 15));

        const dim = dimRefs.current[index];
        if (dim) {
          dim.style.opacity = away < 0.12 ? "0" : String(Math.min(0.28, away * 0.16).toFixed(3));
        }
      }

      const nearest = ((Math.round(value) % total) + total) % total;
      if (nearest !== shownRef.current) {
        shownRef.current = nearest;
        setActive(nearest);
      }
    },
    [total],
  );

  useEffect(() => {
    const reduced = prefersReducedMotion();
    const spring = new Spring(0, { response: reduced ? 0.6 : 0.42, damping: 1 }, (value) => {
      progressRef.current = value;
      paint(value);
    });
    springRef.current = spring;
    paint(0);
    return () => {
      spring.stop();
      springRef.current = null;
    };
  }, [paint]);

  /** Go to a card the short way round, with an optional flick speed. */
  const goTo = useCallback(
    (target: number, velocity = 0) => {
      const spring = springRef.current;
      if (!spring) return;

      const current = progressRef.current;
      let next = target;
      while (next - current > total / 2) next -= total;
      while (current - next > total / 2) next += total;

      if (prefersReducedMotion()) {
        spring.set(next);
        return;
      }
      spring.to(next, velocity);
      if ("vibrate" in navigator) navigator.vibrate(4);
    },
    [total],
  );

  const move = useCallback(
    (step: number) => {
      goTo(Math.round(progressRef.current) + step);
    },
    [goTo],
  );

  const current = cards[active];

  return (
    <div className="mt-6 sm:mt-8">
      {/* Quick-Jump Tactile Format Dock */}
      <div
        role="tablist"
        aria-label="Jump to card format"
        className="mx-auto mb-6 flex max-w-[920px] flex-wrap items-center justify-center gap-1.5 sm:gap-2"
      >
        {cards.map((card, index) => {
          const isSelected = index === active;
          return (
            <button
              key={card.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => goTo(index)}
              className={`press inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition ${
                isSelected
                  ? "border-shopink bg-shopink text-wall shadow-[0_10px_24px_-14px_rgba(20,20,16,0.45)]"
                  : "border-shopink/14 bg-sheet text-quiet hover:border-shopink/35 hover:text-shopink"
              }`}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: card.material.accent }}
                aria-hidden="true"
              />
              <span>{card.title}</span>
            </button>
          );
        })}
      </div>

      {/* Elevated 3D Fan Stage */}
      <div
        ref={stackRef}
        role="group"
        aria-label="Card types"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            move(event.key === "ArrowLeft" ? -1 : 1);
          }
        }}
        className="relative isolate mx-auto h-[505px] w-full max-w-[1040px] touch-pan-y select-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-bottle sm:h-[550px] lg:h-[590px]"
        onPointerDown={(event) => {
          if (event.pointerType === "mouse" && event.button !== 0) return;
          if ((event.target as HTMLElement).closest("a")) return;
          springRef.current?.stop();
          draggingRef.current = true;
          movedRef.current = false;
          startXRef.current = event.clientX;
          startProgressRef.current = progressRef.current;
          historyRef.current = [{ x: event.clientX, t: performance.now() }];
        }}
        onPointerMove={(event) => {
          if (!draggingRef.current) return;
          const delta = event.clientX - startXRef.current;
          if (!movedRef.current && Math.abs(delta) > 5) {
            movedRef.current = true;
            event.currentTarget.setPointerCapture(event.pointerId);
          }
          if (!movedRef.current) return;

          const value = startProgressRef.current - delta / spreadRef.current;
          progressRef.current = value;
          paint(value);

          const history = historyRef.current;
          history.push({ x: event.clientX, t: performance.now() });
          if (history.length > 6) history.shift();
        }}
        onPointerUp={(event) => {
          if (!draggingRef.current) return;
          draggingRef.current = false;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
          if (!movedRef.current) return;

          const history = historyRef.current;
          let velocity = 0;
          if (history.length >= 2) {
            const first = history[0];
            const last = history[history.length - 1];
            const seconds = (last.t - first.t) / 1000;
            if (seconds > 0.001) velocity = -(last.x - first.x) / seconds / spreadRef.current;
          }

          const value = progressRef.current;
          const target = Math.round(prefersReducedMotion() ? value : value + project(velocity));
          goTo(target, velocity);
        }}
        onPointerCancel={(event) => {
          if (!draggingRef.current) return;
          draggingRef.current = false;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        }}
      >
        {/* Soft grounded floor shadow beneath the active card */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 bottom-5 h-10 w-[260px] -translate-x-1/2 rounded-full bg-shopink/20 blur-2xl sm:w-[320px]"
        />

        {cards.map((card, index) => {
          const isActive = index === active;
          const isSide =
            !isActive && (index === (active + 1) % total || index === (active + total - 1) % total);
          const rest = index === 0 ? 0 : index === 1 ? 1 : null;

          return (
            <div
              key={card.id}
              ref={(node) => {
                cardRefs.current[index] = node;
              }}
              className="absolute left-1/2 top-2 w-[300px] [will-change:transform,opacity] sm:w-[344px] lg:w-[392px]"
              style={
                rest === null
                  ? { transform: "translate3d(-50%, 28px, 0) scale(0.83)", opacity: 0, zIndex: 0 }
                  : {
                      transform: `translate3d(calc(-50% + ${rest * 200}px), ${rest * 14}px, 0) rotate(${rest * 5.2}deg) scale(${rest === 0 ? 1 : 0.915})`,
                      opacity: 1,
                      zIndex: rest === 0 ? 100 : 85,
                    }
              }
            >
              <div
                role={isSide ? "button" : undefined}
                tabIndex={isSide ? 0 : undefined}
                aria-label={isSide ? `Show ${card.title}` : undefined}
                onClick={() => {
                  if (movedRef.current) return;
                  if (index !== shownRef.current) goTo(index);
                }}
                onKeyDown={(event) => {
                  if (!isSide) return;
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    goTo(index);
                    stackRef.current?.focus({ preventScroll: true });
                  }
                }}
                className={`h-[468px] sm:h-[510px] lg:h-[545px] ${isSide ? "cursor-pointer" : ""}`}
              >
                <CardPreview
                  card={card}
                  isActive={isActive}
                  dimRef={(node) => {
                    dimRefs.current[index] = node;
                  }}
                />
              </div>
            </div>
          );
        })}

        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => {
            if (!movedRef.current) move(-1);
          }}
          className="absolute -left-4 top-0 z-[130] h-[468px] w-[72px] cursor-pointer sm:hidden"
        />
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => {
            if (!movedRef.current) move(1);
          }}
          className="absolute -right-4 top-0 z-[130] h-[468px] w-[72px] cursor-pointer sm:hidden"
        />
      </div>

      <div className="mx-auto mt-2 max-w-[560px] px-5 text-center" aria-live="polite">
        <div className="inline-flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.16em] text-muted">
          <span>{String(active + 1).padStart(2, "0")} / 08</span>
          <span>·</span>
          <span>{current.material.finish}</span>
        </div>
        <h2 className="mt-1.5 font-display text-[32px] font-semibold leading-[1.04] tracking-[-0.035em] sm:text-[38px] lg:text-[42px]">
          {current.title}
        </h2>
        <p className="mx-auto mt-2 max-w-[40ch] text-[15.5px] leading-[1.52] text-quiet sm:text-[17px]">
          {current.description}
        </p>
      </div>

      <div className="mt-6 flex items-center justify-center gap-3 sm:gap-5">
        <button
          type="button"
          onClick={() => move(-1)}
          aria-label="Previous card"
          className="press grid h-[54px] w-[54px] shrink-0 place-items-center rounded-full border border-shopink/20 bg-sheet text-shopink shadow-[0_10px_24px_-14px_rgba(20,20,16,0.2)] transition hover:border-shopink/45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-bottle sm:h-[60px] sm:w-[60px]"
        >
          <Arrow back />
        </button>

        <Link
          href={current.joinUrl}
          className="press inline-flex h-[54px] min-w-0 flex-1 items-center justify-center rounded-full bg-lime px-6 text-[16px] font-semibold text-shopink shadow-[0_16px_32px_-16px_rgba(142,212,98,0.75)] transition hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-shopink sm:h-[60px] sm:max-w-[340px] sm:text-[17px]"
        >
          Choose this card
        </Link>

        <button
          type="button"
          onClick={() => move(1)}
          aria-label="Next card"
          className="press grid h-[54px] w-[54px] shrink-0 place-items-center rounded-full border border-shopink/20 bg-sheet text-shopink shadow-[0_10px_24px_-14px_rgba(20,20,16,0.2)] transition hover:border-shopink/45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-bottle sm:h-[60px] sm:w-[60px]"
        >
          <Arrow />
        </button>
      </div>

      <p className="mt-5 text-center font-mono text-[11.5px] uppercase tracking-[0.14em] text-quiet">
        Drag, swipe, click tabs, or tap a side card
      </p>

      <p className="mt-3 text-center text-[14.5px] text-quiet">
        Already have a shop with us?{" "}
        <Link
          href="/staff/login"
          className="press inline-block font-semibold text-shopink underline decoration-bottle decoration-2 underline-offset-4"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
