"use client";

import { useEffect, useState } from "react";
import { prefersReducedMotion } from "@/lib/motion/spring";

type ReviewMode = "happy" | "private";

/**
 * Animated scene 01: Apple + Google Wallet cards glide into a pocket,
 * with a live shimmer sweep and instant fan spread on hover.
 */
function WalletPassScene() {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative flex h-[176px] items-center justify-center overflow-hidden rounded-[20px] border border-shopink/12 bg-wall px-4"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          background:
            "radial-gradient(circle at 50% 25%, rgba(142,212,98,0.28), transparent 65%)",
        }}
      />

      <div className="relative flex w-full max-w-[240px] items-end justify-center pt-5">
        {/* Google Wallet backing card */}
        <div
          className="absolute bottom-7 left-3 w-[178px] rounded-[16px] border border-shopink/15 bg-sheet p-3 shadow-[0_14px_28px_-18px_rgba(20,20,16,0.28)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            transform: hovered
              ? "translate3d(-12px, -14px, 0) rotate(-7deg)"
              : "translate3d(-4px, -4px, 0) rotate(-4deg)",
          }}
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-muted">
              Google Wallet
            </span>
            <span className="h-2 w-2 rounded-full bg-sky" />
          </div>
          <div className="mt-2.5 flex items-center gap-1.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <span
                key={i}
                className={`h-2.5 w-2.5 rounded-full ${i < 4 ? "bg-sky" : "bg-shopink/15"}`}
              />
            ))}
          </div>
        </div>

        {/* Apple Wallet front dark card */}
        <div
          className="relative z-10 w-[196px] overflow-hidden rounded-[18px] border border-white/15 bg-shopink p-3.5 text-wall shadow-[0_22px_38px_-18px_rgba(20,20,16,0.55)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            transform: hovered
              ? "translate3d(10px, -8px, 0) rotate(2deg)"
              : "translate3d(6px, 0, 0) rotate(0deg)",
          }}
        >
          <div
            aria-hidden="true"
            className="anim-shine-sweep pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-transparent via-white/25 to-transparent"
          />
          <div className="relative flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="grid h-4 w-4 place-items-center rounded-full bg-lime">
                <span className="h-1.5 w-1.5 rounded-full bg-shopink" />
              </span>
              <span className="text-[10.5px] font-medium">Marlow Coffee</span>
            </div>
            <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-lime">
              Wallet
            </span>
          </div>

          <div className="relative mt-3 flex items-baseline justify-between">
            <div>
              <span className="font-display text-[22px] font-semibold leading-none tabular-nums">
                6
              </span>
              <span className="ml-1 text-[9.5px] text-wall/65">of 8 stamps</span>
            </div>
            <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[8px] text-lime">
              0 MB · No app
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Animated scene 02: Live lock-screen notification pill dropping in as stamps update.
 */
function LockScreenScene({ step }: { step: number }) {
  const notifications = [
    { stamp: "6 of 8", text: "2 more visits for your free flat white" },
    { stamp: "7 of 8", text: "1 more coffee until your reward is ready" },
    { stamp: "8 of 8", text: "Reward ready · Show card for free coffee" },
  ];
  const current = notifications[step % notifications.length];

  return (
    <div className="relative flex h-[176px] flex-col items-center justify-end overflow-hidden rounded-[20px] border border-shopink/12 bg-shopink px-4 pt-4 text-wall">
      {/* Subtle top glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 h-32 w-48 rounded-full blur-2xl"
        style={{ background: "rgba(255,112,93,0.22)" }}
      />

      {/* Stylized phone frame top */}
      <div className="relative flex h-full w-full max-w-[238px] flex-col rounded-t-[24px] border-x border-t border-white/15 bg-white/[0.05] px-3 pt-3">
        <div className="mx-auto h-1 w-10 rounded-full bg-white/25" />
        <div className="mt-2.5 text-center font-display text-[22px] font-medium leading-none tracking-[-0.04em] tabular-nums text-wall/90">
          09:41
        </div>

        {/* Animated lock-screen pass update banner */}
        <div className="mt-3 rounded-[14px] border border-white/15 bg-sheet px-3 py-2.5 text-shopink shadow-[0_14px_26px_-14px_rgba(0,0,0,0.6)] transition-all duration-500">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <span className="grid h-4 w-4 place-items-center rounded-[5px] bg-lime">
                <span className="h-1.5 w-1.5 rounded-full bg-shopink" />
              </span>
              <span className="text-[10px] font-semibold tracking-tight">Marlow Coffee</span>
            </span>
            <span className="font-mono text-[8.5px] font-semibold uppercase tracking-[0.12em] text-bottledeep">
              {current.stamp}
            </span>
          </div>
          <p className="mt-1 text-[10.5px] leading-snug text-quiet">{current.text}</p>
        </div>
      </div>
    </div>
  );
}

/**
 * Animated scene 03: Pulsing geofence radar around the storefront pinning nearby cardholders.
 */
function GeofenceRadarScene() {
  return (
    <div className="relative flex h-[176px] items-center justify-center overflow-hidden rounded-[20px] border border-shopink/12 bg-wall px-4">
      {/* Map grid lines */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(44,46,42,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(44,46,42,0.06) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      />

      {/* Radar rings */}
      <div className="relative grid h-28 w-28 place-items-center">
        <span
          aria-hidden="true"
          className="anim-radar-ring absolute inset-0 rounded-full border border-lime bg-lime/15"
        />
        <span
          aria-hidden="true"
          className="anim-radar-ring-delay absolute inset-0 rounded-full border border-bottle/50"
        />
        <span
          aria-hidden="true"
          className="absolute inset-4 rounded-full border border-dashed border-shopink/25"
        />

        {/* Shop beacon */}
        <div className="relative z-10 grid h-9 w-9 place-items-center rounded-full border-2 border-sheet bg-shopink text-lime shadow-[0_8px_18px_-8px_rgba(20,20,16,0.55)]">
          <span className="h-2.5 w-2.5 rounded-full bg-lime" />
        </div>
      </div>

      {/* Floating nearby passholder nudge pill */}
      <div className="anim-float-slow absolute bottom-3 left-3 right-3 mx-auto flex max-w-[238px] items-center justify-between gap-2 rounded-full border border-shopink/15 bg-sheet px-3 py-1.5 shadow-[0_12px_24px_-14px_rgba(20,20,16,0.28)]">
        <span className="flex items-center gap-1.5 text-[10px] font-medium text-shopink">
          <span className="h-2 w-2 rounded-full bg-lime" />
          100m near Marlow · Pass surfaced
        </span>
        <span className="font-mono text-[8.5px] uppercase text-bottledeep">Auto</span>
      </div>
    </div>
  );
}

/**
 * Animated scene 04: Interactive Review Split-Router (5★ -> Google Reviews vs Low -> Private Inbox).
 */
function ReviewRouterScene({
  mode,
  onSelect,
}: {
  mode: ReviewMode;
  onSelect: (mode: ReviewMode) => void;
}) {
  const isHappy = mode === "happy";

  return (
    <div className="relative flex h-[196px] flex-col justify-between overflow-hidden rounded-[22px] border border-shopink/12 bg-wall p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-full border border-shopink/15 bg-sheet p-0.5">
          <button
            type="button"
            onClick={() => onSelect("happy")}
            className={`cursor-pointer rounded-full px-3 py-1 font-mono text-[10px] uppercase tracking-[0.12em] transition ${
              isHappy ? "bg-shopink text-wall" : "text-quiet hover:text-shopink"
            }`}
          >
            5★ Happy regular
          </button>
          <button
            type="button"
            onClick={() => onSelect("private")}
            className={`cursor-pointer rounded-full px-3 py-1 font-mono text-[10px] uppercase tracking-[0.12em] transition ${
              !isHappy ? "bg-coral text-shopink font-semibold" : "text-quiet hover:text-shopink"
            }`}
          >
            2★ Issue caught
          </button>
        </div>

        <span className="flex items-center gap-0.5" aria-hidden="true">
          {Array.from({ length: 5 }).map((_, i) => {
            const lit = isHappy ? true : i < 2;
            return (
              <svg
                key={i}
                viewBox="0 0 20 20"
                className={`h-3.5 w-3.5 transition-colors duration-300 ${
                  lit ? (isHappy ? "fill-bottledeep" : "fill-coral") : "fill-shopink/15"
                }`}
              >
                <path d="m10 1.8 2.4 5 5.5.8-4 3.9.9 5.5-4.8-2.6-4.8 2.6.9-5.5-4-3.9 5.5-.8L10 1.8Z" />
              </svg>
            );
          })}
        </span>
      </div>

      {/* Animated branching flow visual */}
      <div className="relative my-auto grid grid-cols-[auto_1fr_auto] items-center gap-3 pt-2">
        <div className="rounded-[14px] border border-shopink/15 bg-sheet px-3 py-2.5 text-center shadow-[0_10px_20px_-14px_rgba(20,20,16,0.2)]">
          <div className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-muted">Visit #4</div>
          <div className="mt-0.5 text-[11.5px] font-semibold">Quick check</div>
        </div>

        {/* SVG curved routing tracks */}
        <svg viewBox="0 0 140 74" className="h-[74px] w-full overflow-visible" aria-hidden="true">
          <path
            d="M 4 37 C 46 37, 68 14, 134 14"
            fill="none"
            stroke="currentColor"
            strokeWidth={isHappy ? "2.4" : "1.4"}
            strokeDasharray="5 5"
            className={`transition-colors duration-300 ${
              isHappy ? "anim-dash-travel text-bottledeep" : "text-shopink/20"
            }`}
          />
          <path
            d="M 4 37 C 46 37, 68 60, 134 60"
            fill="none"
            stroke="currentColor"
            strokeWidth={!isHappy ? "2.4" : "1.4"}
            strokeDasharray="5 5"
            className={`transition-colors duration-300 ${
              !isHappy ? "anim-dash-travel text-coral" : "text-shopink/20"
            }`}
          />
        </svg>

        <div className="flex flex-col gap-2">
          <div
            className={`rounded-[12px] border px-3 py-1.5 text-[11px] font-medium transition-all duration-300 ${
              isHappy
                ? "scale-105 border-bottle bg-lime/35 text-shopink shadow-[0_10px_20px_-14px_rgba(20,20,16,0.28)]"
                : "border-shopink/12 bg-sheet/65 text-muted opacity-65"
            }`}
          >
            Public Google Review
          </div>
          <div
            className={`rounded-[12px] border px-3 py-1.5 text-[11px] font-medium transition-all duration-300 ${
              !isHappy
                ? "scale-105 border-coral bg-coral/25 text-shopink shadow-[0_10px_20px_-14px_rgba(20,20,16,0.28)]"
                : "border-shopink/12 bg-sheet/65 text-muted opacity-65"
            }`}
          >
            Private Owner Inbox
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between font-mono text-[10px] text-quiet">
        <span>
          {isHappy
            ? "Sent directly to your Google review link"
            : "Captured privately before a public 1★"}
        </span>
        <span className="text-shopink font-medium">{isHappy ? "+1 Review" : "Saved"}</span>
      </div>
    </div>
  );
}

/**
 * Animated scene 05: Connected referral bridge pulsing +1 bonus to both friend cards.
 */
function ReferralBridgeScene({ pulse }: { pulse: number }) {
  const bonusActive = pulse % 2 === 1;

  return (
    <div className="relative flex h-[196px] flex-col justify-between overflow-hidden rounded-[22px] border border-white/10 bg-shopink p-4 text-wall sm:p-5">
      <div className="flex items-center justify-between font-mono text-[9.5px] uppercase tracking-[0.16em] text-wall/65">
        <span>Invite bridge · Double reward</span>
        <span className="text-lime">{bonusActive ? "+1 Both cards" : "Invite shared"}</span>
      </div>

      <div className="relative my-auto grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        {/* Regular card */}
        <div
          className={`rounded-[16px] border p-3 transition-all duration-500 ${
            bonusActive
              ? "border-lime bg-white/12 shadow-[0_0_24px_-8px_rgba(142,212,98,0.65)]"
              : "border-white/15 bg-white/[0.06]"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium">Maya</span>
            <span className="rounded-full bg-lime px-1.5 py-0.5 font-mono text-[8.5px] font-semibold text-shopink">
              {bonusActive ? "+1 stamp" : "Regular"}
            </span>
          </div>
          <div className="mt-2.5 flex gap-1">
            {Array.from({ length: 6 }).map((_, i) => (
              <span
                key={i}
                className={`h-2.5 w-2.5 rounded-full transition-colors duration-300 ${
                  i < (bonusActive ? 5 : 4) ? "bg-lime" : "border border-white/30"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Animated invite arc */}
        <div className="flex flex-col items-center">
          <svg viewBox="0 0 64 24" className="h-6 w-14 text-lime" aria-hidden="true">
            <path
              d="M 2 18 Q 32 -4 62 14"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray="4 4"
              className="anim-dash-travel"
            />
          </svg>
          <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-lime">
            joins
          </span>
        </div>

        {/* Friend card */}
        <div
          className={`rounded-[16px] border p-3 transition-all duration-500 ${
            bonusActive
              ? "border-lime bg-white/12 shadow-[0_0_24px_-8px_rgba(142,212,98,0.65)]"
              : "border-white/15 bg-white/[0.06]"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium">Sam (Friend)</span>
            <span className="rounded-full bg-lime px-1.5 py-0.5 font-mono text-[8.5px] font-semibold text-shopink">
              {bonusActive ? "+1 bonus" : "1st visit"}
            </span>
          </div>
          <div className="mt-2.5 flex gap-1">
            {Array.from({ length: 6 }).map((_, i) => (
              <span
                key={i}
                className={`h-2.5 w-2.5 rounded-full transition-colors duration-300 ${
                  i < (bonusActive ? 2 : 1) ? "bg-lime" : "border border-white/30"
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between font-mono text-[10px] text-wall/70">
        <span>No promo codes to type</span>
        <span className="text-lime">Both earn automatically</span>
      </div>
    </div>
  );
}

/**
 * Interactive kinetic Full Card Loop bar: lets users watch or click stamps 1..8
 * filling into a reward unlock and seamless cycle reset.
 */
function FullCardLoopBar({ activeStamp, onSelect }: { activeStamp: number; onSelect: (idx: number) => void }) {
  const full = activeStamp >= 8;

  return (
    <div className="story-in mt-6 rounded-[28px] border border-shopink/15 bg-sheet p-5 shadow-[0_20px_44px_-30px_rgba(20,20,16,0.22)] sm:px-7 sm:py-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
            <span className="h-2 w-2 rounded-full bg-lime" />
            Full card loop
          </span>

          <div className="flex items-center gap-1.5" role="group" aria-label="Interactive stamp loop preview">
            {Array.from({ length: 8 }).map((_, index) => {
              const filled = index < activeStamp;
              const isTip = index === activeStamp - 1;
              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => onSelect(index + 1)}
                  aria-label={`Preview ${index + 1} of 8 stamps`}
                  className={`relative h-[22px] w-[22px] cursor-pointer rounded-full border transition-all duration-300 ${
                    filled
                      ? "scale-100 border-shopink bg-lime"
                      : "border-shopink/25 bg-wall hover:border-shopink/60"
                  }`}
                >
                  {isTip ? (
                    <span
                      aria-hidden="true"
                      className="anim-stamp-ring pointer-events-none absolute inset-0 rounded-full border border-lime"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
          <span className="font-mono text-[11px] tabular-nums text-quiet">{activeStamp}/8</span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <svg viewBox="0 0 36 16" className="hidden h-4 w-8 text-quiet sm:block" aria-hidden="true">
            <path
              d="M 2 8 L 32 8 M 27 3 L 33 8 L 27 13"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="4 4"
              className={full ? "anim-dash-travel text-bottledeep" : ""}
            />
          </svg>

          <span
            className={`rounded-[12px] border px-3.5 py-2 text-[13px] font-semibold transition-all duration-300 ${
              full
                ? "scale-105 border-shopink bg-lime text-shopink shadow-[0_10px_24px_-12px_rgba(142,212,98,0.8)]"
                : "border-dashed border-shopink/40 bg-wall text-shopink"
            }`}
          >
            {full ? "Unlocked: A free flat white" : "A free flat white"}
          </span>

          <svg viewBox="0 0 36 16" className="hidden h-4 w-8 text-quiet sm:block" aria-hidden="true">
            <path
              d="M 2 8 L 32 8 M 27 3 L 33 8 L 27 13"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          <span className="text-[13.5px]">
            <span className="font-semibold text-shopink">They come back</span>{" "}
            <span className="text-muted">and start a new card.</span>
          </span>
        </div>
      </div>
    </div>
  );
}

export default function WhyItPaysMotion() {
  const [tick, setTick] = useState(0);
  const [reviewOverride, setReviewOverride] = useState<ReviewMode | null>(null);
  const [stampOverride, setStampOverride] = useState<number | null>(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const id = window.setInterval(() => {
      setTick((value) => value + 1);
    }, 2200);
    return () => window.clearInterval(id);
  }, []);

  const reviewMode: ReviewMode = reviewOverride ?? (tick % 4 < 2 ? "happy" : "private");
  const stampCount = stampOverride ?? ((tick % 8) + 1);

  return (
    <>
      <div className="mt-9 grid gap-5 md:grid-cols-2 lg:grid-cols-6">
        {/* 01 Wallet Card */}
        <article className="story-in editorial-card flex flex-col rounded-[30px] border border-shopink/14 bg-sheet p-5 lg:col-span-2">
          <WalletPassScene />
          <div className="mt-5 flex items-center justify-between font-mono text-[10.5px] uppercase tracking-[0.16em] text-muted">
            <span>01 / Zero app</span>
            <span className="text-sky">Apple & Google</span>
          </div>
          <h3 className="mt-2.5 font-display text-[20px] font-medium leading-[1.15] tracking-[-0.025em]">
            A card in their wallet
          </h3>
          <p className="mt-2 text-[14.5px] leading-[1.55] text-quiet">
            It sits in Apple Wallet or Google Wallet with your logo and colours. There is no app to
            download.
          </p>
          <p className="mt-auto flex items-center gap-2 border-t border-dashed border-shopink/18 pt-3.5 text-[12px] text-quiet">
            <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-lime" />
            Fewer steps to join
          </p>
        </article>

        {/* 02 Lock Screen */}
        <article className="story-in editorial-card flex flex-col rounded-[30px] border border-shopink/14 bg-sheet p-5 lg:col-span-2">
          <LockScreenScene step={tick} />
          <div className="mt-5 flex items-center justify-between font-mono text-[10.5px] uppercase tracking-[0.16em] text-muted">
            <span>02 / Push updates</span>
            <span className="text-coral">Live count</span>
          </div>
          <h3 className="mt-2.5 font-display text-[20px] font-medium leading-[1.15] tracking-[-0.025em]">
            A note on the lock screen
          </h3>
          <p className="mt-2 text-[14.5px] leading-[1.55] text-quiet">
            Each stamp says how many are left, or that the reward is ready. No email list and no
            texts.
          </p>
          <p className="mt-auto flex items-center gap-2 border-t border-dashed border-shopink/18 pt-3.5 text-[12px] text-quiet">
            <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-lime" />
            No message costs
          </p>
        </article>

        {/* 03 Location Nudge */}
        <article className="story-in editorial-card flex flex-col rounded-[30px] border border-shopink/14 bg-sheet p-5 md:col-span-2 lg:col-span-2">
          <GeofenceRadarScene />
          <div className="mt-5 flex items-center justify-between font-mono text-[10.5px] uppercase tracking-[0.16em] text-muted">
            <span>03 / Geofence</span>
            <span className="text-bottledeep">Walk-by nudge</span>
          </div>
          <h3 className="mt-2.5 font-display text-[20px] font-medium leading-[1.15] tracking-[-0.025em]">
            A nudge near your shop
          </h3>
          <p className="mt-2 text-[14.5px] leading-[1.55] text-quiet">
            Add your address. The card surfaces on the lock screen when someone who has it walks
            past.
          </p>
          <p className="mt-auto flex items-center gap-2 border-t border-dashed border-shopink/18 pt-3.5 text-[12px] text-quiet">
            <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-lime" />
            A reason to step in
          </p>
        </article>

        {/* 04 Smart Review Routing (wide visual card) */}
        <article className="story-in editorial-card flex flex-col rounded-[30px] border border-shopink/14 bg-sheet p-5 sm:p-6 lg:col-span-3">
          <ReviewRouterScene
            mode={reviewMode}
            onSelect={(selected) => setReviewOverride(selected)}
          />
          <div className="mt-5 flex items-center justify-between font-mono text-[10.5px] uppercase tracking-[0.16em] text-muted">
            <span>04 / Reputation guard</span>
            <span className="text-coral">Click 5★ / 2★ above</span>
          </div>
          <h3 className="mt-2.5 font-display text-[21px] font-medium leading-[1.15] tracking-[-0.025em]">
            Reviews from happy regulars
          </h3>
          <p className="mt-2 max-w-[52ch] text-[14.5px] leading-[1.55] text-quiet">
            After the visits you choose, the card asks for a Google review. A low private rating
            reaches your inbox first so you can fix it quietly.
          </p>
          <p className="mt-auto flex items-center gap-2 border-t border-dashed border-shopink/18 pt-3.5 text-[12px] text-quiet">
            <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-lime" />
            More public reviews, less awkward asking
          </p>
        </article>

        {/* 05 Referral Loop (wide visual card) */}
        <article className="story-in editorial-card flex flex-col rounded-[30px] border border-shopink/14 bg-sheet p-5 sm:p-6 lg:col-span-3">
          <ReferralBridgeScene pulse={tick} />
          <div className="mt-5 flex items-center justify-between font-mono text-[10.5px] uppercase tracking-[0.16em] text-muted">
            <span>05 / Word of mouth</span>
            <span className="text-bottledeep">Double bonus</span>
          </div>
          <h3 className="mt-2.5 font-display text-[21px] font-medium leading-[1.15] tracking-[-0.025em]">
            A friend brings a friend
          </h3>
          <p className="mt-2 max-w-[52ch] text-[14.5px] leading-[1.55] text-quiet">
            A regular shares their card link. When their friend joins and checks in at your counter,
            both cards receive a bonus stamp automatically.
          </p>
          <p className="mt-auto flex items-center gap-2 border-t border-dashed border-shopink/18 pt-3.5 text-[12px] text-quiet">
            <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-lime" />
            Regulars bring new locals in
          </p>
        </article>
      </div>

      <FullCardLoopBar
        activeStamp={stampCount}
        onSelect={(count) => setStampOverride(count)}
      />
    </>
  );
}
