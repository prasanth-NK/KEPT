"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/lib/motion/spring";

const EASE_IN_OUT = "cubic-bezier(0.65, 0, 0.35, 1)";
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const EASE_FLIGHT = "cubic-bezier(0.32, 0.72, 0, 1)";

function MiniStampSlots() {
  return (
    <div className="mt-2.5 grid grid-cols-4 gap-1.5">
      {Array.from({ length: 8 }, (_, idx) => {
        const filled = idx < 5;
        const star = idx === 7;
        return (
          <div
            key={idx}
            className="grid h-5 place-items-center rounded-full text-[9px] font-bold"
            style={
              filled
                ? { backgroundColor: "#E8D3AE", color: "#3B2A20" }
                : { border: "1px solid rgba(255,255,255,0.22)", color: "#E3D3C0" }
            }
          >
            {filled ? "✓" : star ? "★" : idx + 1}
          </div>
        );
      })}
    </div>
  );
}

function MiniCardBody() {
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="grid h-6 w-6 shrink-0 place-items-center rounded-[7px] text-[10px] font-extrabold"
            style={{ backgroundColor: "#E8D3AE", color: "#3B2A20" }}
          >
            AO
          </span>
          <div>
            <div className="text-[12px] font-bold leading-tight text-[#FBF6EC]">Alder &amp; Oat</div>
            <div className="text-[10px] text-[#E3D3C0]">Soho, London</div>
          </div>
        </div>
        <div className="text-right leading-none">
          <div className="text-[10px] text-[#E3D3C0]">Stamps</div>
          <div className="mt-0.5 text-[14px] font-extrabold text-[#E8D3AE]">5/8</div>
        </div>
      </div>
      <MiniStampSlots />
    </>
  );
}

/**
 * Hero phone mockup with Animation #4 (Card into wallet) from design/motion/spec.md:
 * - Plays once when entering the viewport (IntersectionObserver).
 * - Uses only transform and opacity via the Web Animations API.
 * - Never blocks interaction; flying overlay uses pointer-events: none.
 * - Respects prefers-reduced-motion: reduce (jumps to the wallet end state with a 200ms fade).
 */
export default function HeroWalletMotion() {
  const stageRef = useRef<HTMLDivElement>(null);
  const joinRef = useRef<HTMLDivElement>(null);
  const walletRef = useRef<HTMLDivElement>(null);
  const srcCardRef = useRef<HTMLDivElement>(null);
  const dstCardRef = useRef<HTMLDivElement>(null);
  const tideRef = useRef<HTMLDivElement>(null);
  const marlowRef = useRef<HTMLDivElement>(null);
  const flyRef = useRef<HTMLDivElement>(null);
  const addedRef = useRef<HTMLDivElement>(null);

  const runningRef = useRef<Animation[]>([]);
  const playedOnceRef = useRef(false);
  const [hasPlayed, setHasPlayed] = useState(false);

  const clearAnimations = useCallback(() => {
    for (const a of runningRef.current) {
      try {
        a.cancel();
      } catch {
        // Ignore already-finished animations
      }
    }
    runningRef.current = [];
  }, []);

  const setStaticState = useCallback((showWallet: boolean) => {
    const join = joinRef.current;
    const wallet = walletRef.current;
    const dst = dstCardRef.current;
    const fly = flyRef.current;
    const added = addedRef.current;
    const tide = tideRef.current;
    const marlow = marlowRef.current;
    if (!join || !wallet || !dst || !fly || !added || !tide || !marlow) return;

    join.style.opacity = showWallet ? "0" : "1";
    join.style.transform = "none";
    wallet.style.opacity = showWallet ? "1" : "0";
    dst.style.opacity = showWallet ? "1" : "0";
    fly.style.opacity = "0";
    fly.style.transform = "none";
    added.style.opacity = showWallet ? "1" : "0";
    added.style.transform = "translateX(-50%)";
    tide.style.transform = "none";
    marlow.style.transform = "none";
  }, []);

  const playSequence = useCallback(
    async (withFadeOnReduce = false) => {
      clearAnimations();
      const stage = stageRef.current;
      const join = joinRef.current;
      const wallet = walletRef.current;
      const src = srcCardRef.current;
      const dst = dstCardRef.current;
      const tide = tideRef.current;
      const marlow = marlowRef.current;
      const fly = flyRef.current;
      const added = addedRef.current;
      if (!stage || !join || !wallet || !src || !dst || !tide || !marlow || !fly || !added) return;

      setHasPlayed(true);

      if (prefersReducedMotion()) {
        setStaticState(true);
        if (withFadeOnReduce) {
          const fade = stage.animate([{ opacity: 0.45 }, { opacity: 1 }], {
            duration: 200,
            easing: EASE_OUT,
            fill: "forwards",
          });
          runningRef.current.push(fade);
        }
        return;
      }

      setStaticState(false);

      const stageBox = stage.getBoundingClientRect();
      const fromBox = src.getBoundingClientRect();
      const toBox = dst.getBoundingClientRect();
      const left = fromBox.left - stageBox.left;
      const top = fromBox.top - stageBox.top;
      const dx = toBox.left - fromBox.left;
      const dy = toBox.top - fromBox.top;
      const scale = fromBox.width > 0 ? toBox.width / fromBox.width : 1;

      fly.style.left = `${left}px`;
      fly.style.top = `${top}px`;
      fly.style.width = `${fromBox.width}px`;
      fly.style.opacity = "1";

      const track = (el: HTMLElement, frames: Keyframe[], opts: KeyframeAnimationOptions) => {
        const anim = el.animate(frames, { fill: "forwards", ...opts });
        runningRef.current.push(anim);
        return anim;
      };

      track(
        join,
        [
          { opacity: 1, transform: "scale(1)" },
          { opacity: 0, transform: "scale(0.98)" },
        ],
        { duration: 420, easing: EASE_IN_OUT, delay: 160 },
      );

      track(wallet, [{ opacity: 0 }, { opacity: 1 }], {
        duration: 420,
        easing: EASE_IN_OUT,
        delay: 160,
      });

      track(
        marlow,
        [
          { transform: "translateY(0)" },
          { transform: "translateY(-14px)", offset: 0.55 },
          { transform: "translateY(0)" },
        ],
        { duration: 1100, easing: EASE_IN_OUT, delay: 200 },
      );

      track(
        tide,
        [
          { transform: "translateY(0)" },
          { transform: "translateY(-22px)", offset: 0.55 },
          { transform: "translateY(0)" },
        ],
        { duration: 1100, easing: EASE_IN_OUT, delay: 200 },
      );

      const flight = track(
        fly,
        [
          { transform: "translate(0px, 0px) scale(1)", offset: 0 },
          {
            transform: `translate(${(dx * 0.35).toFixed(1)}px, ${(dy * 0.35 - 26).toFixed(1)}px) scale(${(1 + (scale - 1) * 0.35).toFixed(3)}) rotate(-2deg)`,
            offset: 0.45,
          },
          { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${scale.toFixed(3)}) rotate(0deg)`, offset: 1 },
        ],
        { duration: 1050, easing: EASE_FLIGHT, delay: 120 },
      );

      try {
        await flight.finished;
      } catch {
        return;
      }

      dst.style.opacity = "1";
      fly.style.opacity = "0";
      flight.cancel();

      const badgeAnim = track(
        added,
        [
          { opacity: 0, transform: "translate(-50%, 8px)" },
          { opacity: 1, transform: "translate(-50%, 0px)" },
        ],
        { duration: 300, easing: EASE_OUT },
      );
      try {
        await badgeAnim.finished;
      } catch {
        // Ignore cancelled replay
      }
    },
    [clearAnimations, setStaticState],
  );

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    if (prefersReducedMotion()) {
      setStaticState(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !playedOnceRef.current) {
          playedOnceRef.current = true;
          void playSequence(false);
          observer.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    observer.observe(stage);

    return () => {
      observer.disconnect();
      clearAnimations();
    };
  }, [clearAnimations, playSequence, setStaticState]);

  return (
    <div className="relative flex flex-col items-center">
      <div
        ref={stageRef}
        className="relative mx-auto flex h-[560px] w-full max-w-[460px] items-center justify-center sm:h-[590px]"
      >
        {/* Soft green halo */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-[53%] h-[330px] w-[330px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--kept-green-soft)] sm:h-[380px] sm:w-[380px]"
        />

        {/* Left flanking mini A4 poster card (desktop / wide screens) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-10 left-0 z-[15] hidden w-[142px] -rotate-3 rounded-[16px] bg-[#163A24] p-3 text-[#FBF6EC] shadow-[var(--kept-shadow-card)] sm:block"
        >
          <div className="flex items-center gap-1.5">
            <span className="grid h-5 w-5 place-items-center rounded-[5px] bg-[#A7E67F] text-[9px] font-extrabold text-[#163A24]">
              BB
            </span>
            <span className="text-[11px] font-bold">Bramble Bakery</span>
          </div>
          <p className="mt-1.5 text-[10px] leading-tight text-[#DCE7DE]">
            Collect 8 stamps for a free sourdough loaf
          </p>
          <div className="mt-2.5 rounded-[8px] bg-white p-1.5 text-center">
            <div className="mx-auto grid h-14 w-14 grid-cols-5 gap-0.5 bg-white p-1">
              {[1, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 1, 1, 1, 0, 0, 1, 0, 1, 1, 1, 0, 1, 1, 1].map((bit, i) => (
                <span key={i} className={bit ? "bg-[#111612]" : "bg-transparent"} />
              ))}
            </div>
            <span className="mt-1 block font-mono text-[8px] font-semibold tracking-widest text-[#111612]">
              SCAN TO JOIN
            </span>
          </div>
        </div>

        {/* Right flanking example wallet card (desktop / tablet) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 top-12 z-[5] hidden w-[158px] rotate-6 rounded-[18px] bg-[#14304A] p-3 text-[#F4F9FC] shadow-[var(--kept-shadow-card)] sm:block"
        >
          <div className="flex items-center justify-between text-[10px]">
            <span className="font-bold">Tidepool Coffee</span>
            <span className="text-[#8FD3E8]">Points</span>
          </div>
          <div className="mt-2 text-[18px] font-extrabold leading-none">
            40 <span className="text-[10px] font-normal text-[#BBD7E6]">of 60</span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
            <div className="h-full w-2/3 rounded-full bg-[#8FD3E8]" />
          </div>
          <div className="mt-3 text-[10px] text-[#BBD7E6]">Reward: Free cold brew</div>
        </div>

        {/* Phone shell */}
        <div className="relative z-10 h-[552px] w-[272px] rounded-[42px] bg-[#15181a] p-[10px] shadow-[0_40px_80px_-30px_rgba(17,22,18,0.5),inset_0_0_0_2px_#3a3f42]">
          <div className="relative h-full w-full overflow-hidden rounded-[33px] bg-[#f2f2f7]">
            {/* Dynamic island */}
            <div
              aria-hidden="true"
              className="absolute left-1/2 top-[9px] z-[6] h-[22px] w-[78px] -translate-x-1/2 rounded-full bg-[#15181a]"
            />

            {/* Status bar */}
            <div className="flex justify-between px-5 pt-3.5 text-[12px] font-bold text-[#111612]">
              <span>9:41</span>
              <span aria-hidden="true">●●●</span>
            </div>

            {/* Join screen inside phone (fades out as card moves into wallet) */}
            <div
              ref={joinRef}
              className="pointer-events-none absolute inset-0 px-4 pt-12 text-[#111612]"
            >
              <div className="mb-3 flex items-center gap-2 text-[14px] font-extrabold">
                <span
                  className="grid h-6 w-6 place-items-center rounded-[7px] text-[10px] font-extrabold"
                  style={{ backgroundColor: "#E8D3AE", color: "#3B2A20" }}
                >
                  AO
                </span>
                Alder &amp; Oat
              </div>
              <div ref={srcCardRef} className="rounded-[18px] bg-[#3B2A20] p-3.5 shadow-[var(--kept-shadow-sm)]">
                <MiniCardBody />
              </div>
              <div className="mt-4 text-[18px] leading-tight tracking-tight text-[#111612]">
                <span className="font-light">Get your</span>{" "}
                <span className="font-extrabold">stamp card</span>
              </div>
              <p className="mt-1 text-[12px] leading-snug text-[var(--kept-ink-muted)]">
                Type your first name. Your stamp card goes straight into your phone.
              </p>
              <div className="mt-3 text-[11px] font-semibold text-[#111612]">Your first name</div>
              <div className="mt-1 rounded-[9px] border border-[var(--kept-border-input)] bg-white px-3 py-2 text-[13px] font-medium text-[#111612]">
                Hannah
              </div>
              <div className="mt-2.5 rounded-full bg-[var(--kept-green)] py-2.5 text-center text-[13px] font-bold text-[#111612]">
                Get my card
              </div>
            </div>

            {/* Wallet screen inside phone */}
            <div
              ref={walletRef}
              className="pointer-events-none absolute inset-0 px-3.5 pt-11"
              style={{ opacity: 0 }}
            >
              <div className="mb-2.5 flex items-center justify-between px-1">
                <span className="text-[20px] font-extrabold tracking-tight text-[#111612]">
                  Wallet
                </span>
                <span
                  aria-hidden="true"
                  className="grid h-6 w-6 place-items-center rounded-full bg-[#e4e6ea] text-[14px] font-bold text-[#111612]"
                >
                  +
                </span>
              </div>

              <div className="space-y-1.5">
                <div
                  ref={tideRef}
                  className="rounded-t-[16px] bg-[#14304A] px-3 py-2.5 text-[#F4F9FC]"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-2">
                      <span className="grid h-5 w-5 place-items-center rounded-[5px] bg-[#8FD3E8] text-[9px] font-extrabold text-[#14304A]">
                        TC
                      </span>
                      <div>
                        <div className="font-bold leading-tight">Tidepool Coffee</div>
                        <div className="text-[9px] text-[#BBD7E6]">North Laine, Brighton</div>
                      </div>
                    </div>
                    <span className="text-[10px] text-[#8FD3E8]">Points</span>
                  </div>
                </div>

                <div
                  ref={marlowRef}
                  className="-mt-1 rounded-t-[16px] bg-[#4A2336] px-3 py-2.5 text-[#FFF7FA]"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-2">
                      <span className="grid h-5 w-5 place-items-center rounded-[5px] bg-[#F2B8C6] text-[9px] font-extrabold text-[#4A2336]">
                        MP
                      </span>
                      <div>
                        <div className="font-bold leading-tight">Marlow Pilates</div>
                        <div className="text-[9px] text-[#E6C7D4]">Clifton, Bristol</div>
                      </div>
                    </div>
                    <span className="text-[10px] text-[#F2B8C6]">Visits left</span>
                  </div>
                </div>

                <div
                  ref={dstCardRef}
                  className="-mt-1 rounded-[18px] bg-[#3B2A20] p-3.5 text-[#FBF6EC] shadow-[var(--kept-shadow-md)]"
                  style={{ opacity: 0 }}
                >
                  <MiniCardBody />
                  <div className="mt-3 flex justify-between border-t border-white/15 pt-2.5 text-[10px]">
                    <div>
                      <div className="text-[#E3D3C0]">Reward</div>
                      <div className="font-semibold">Free flat white</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[#E3D3C0]">Member</div>
                      <div className="font-semibold">Hannah P.</div>
                    </div>
                  </div>
                  <div className="mt-3 flex justify-center">
                    <div className="rounded-[9px] bg-white px-2.5 py-2 text-center">
                      <div className="mx-auto grid h-14 w-14 grid-cols-5 gap-0.5 bg-white p-0.5">
                        {[1, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 1, 0, 1, 1].map((bit, i) => (
                          <span key={i} className={bit ? "bg-[#111612]" : "bg-transparent"} />
                        ))}
                      </div>
                      <div className="mt-1 font-mono text-[9px] font-bold tracking-[0.08em] text-[#111612]">
                        K4M8TA
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Flying card overlay */}
        <div
          ref={flyRef}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 z-20 rounded-[18px] bg-[#3B2A20] p-3.5 shadow-[var(--kept-shadow-card)]"
          style={{ opacity: 0 }}
        >
          <MiniCardBody />
        </div>

        {/* Added to Wallet status pill */}
        <div
          ref={addedRef}
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1.5 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full bg-[var(--kept-ink)] px-3.5 py-1.5 text-[12px] font-bold text-white shadow-[var(--kept-shadow-md)]"
          style={{ opacity: 0 }}
        >
          ✓ Added to Wallet
        </div>
      </div>

      <div className="mt-2 flex items-center gap-3 text-[12.5px] text-[var(--kept-ink-muted)]">
        <span>Example preview · Alder &amp; Oat</span>
        {hasPlayed ? (
          <button
            type="button"
            onClick={() => void playSequence(true)}
            className="min-h-[36px] rounded-full border border-[var(--kept-border-strong)] bg-[var(--kept-bg)] px-3 py-1 text-[12px] font-semibold text-[var(--kept-ink)] hover:bg-[var(--kept-surface)]"
          >
            Replay
          </button>
        ) : null}
      </div>
    </div>
  );
}
