"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { prefersReducedMotion } from "@/lib/motion/spring";

type SpinPrizeOption = {
  label: string;
  weight?: number;
};

type Props = {
  serial: string;
  token: string;
  prizes?: SpinPrizeOption[];
  accentColor?: string;
  bgColor?: string;
};

const EASE_WHEEL = "cubic-bezier(0.16, 0.72, 0.12, 1)";
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";

function polar(cx: number, cy: number, r: number, deg: number): [number, number] {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

function splitPrizeLabel(label: string): string[] {
  const trimmed = label.trim();
  if (trimmed.length <= 10 || !trimmed.includes(" ")) return [trimmed];
  const words = trimmed.split(/\s+/);
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
}

/**
 * Interactive prize wheel matching design/motion/spec.md §3:
 * - Server picks the prize by weight first; the phone only starts spinning after
 *   POST /api/cards/[serial]/spin resolves with { prize }.
 * - Rotates forward to the exact angle placing the chosen prize under the top pointer.
 * - Ticks the pointer mechanically as segment edges pass.
 * - Respects prefers-reduced-motion: reduce (jumps to final angle with 200ms fade).
 */
export default function SpinButton({
  serial,
  token,
  prizes = [],
  accentColor = "#D8A25E",
  bgColor = "#1E1F24",
}: Props) {
  const router = useRouter();
  const stageRef = useRef<HTMLDivElement>(null);
  const wheelRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef<SVGSVGElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const angleRef = useRef(0);

  const [wonPrize, setWonPrize] = useState("");
  const [error, setError] = useState("");
  const [spinning, setSpinning] = useState(false);

  const segments = useMemo(() => {
    const valid = prizes.map((p) => p.label.trim()).filter(Boolean);
    if (valid.length >= 2) return valid.slice(0, 6);
    if (valid.length === 1) return [valid[0], "Bonus reward"];
    return ["Prize 1", "Prize 2", "Prize 3", "Prize 4"];
  }, [prizes]);

  const segDeg = 360 / segments.length;

  function computeEndAngle(prizeLabel: string, fromDeg: number) {
    const normalized = prizeLabel.trim().toLowerCase();
    let idx = segments.findIndex((s) => s.toLowerCase() === normalized);
    if (idx < 0) idx = 0;
    const centre = idx * segDeg + segDeg / 2;
    const want = (360 - centre) % 360;
    const turns = 5;
    let end = Math.ceil(fromDeg / 360) * 360 + turns * 360 + want;
    while (end - fromDeg < turns * 360) end += 360;
    return end;
  }

  function tickPointerDuring(anim: Animation, fromDeg: number) {
    const ptr = pointerRef.current;
    const wheel = wheelRef.current;
    if (!ptr || !wheel) return;
    let lastBucket = Math.floor((fromDeg + segDeg / 2) / segDeg);

    const step = () => {
      if (anim.playState !== "running") {
        ptr.style.transform = "none";
        return;
      }
      const m = new DOMMatrixReadOnly(getComputedStyle(wheel).transform);
      const ang = (Math.atan2(m.b, m.a) * 180) / Math.PI;
      const abs = fromDeg + (((ang - fromDeg) % 360) + 360) % 360;
      const bucket = Math.floor((abs + segDeg / 2) / segDeg);
      if (bucket !== lastBucket) {
        lastBucket = bucket;
        ptr.animate(
          [
            { transform: "rotate(0deg)" },
            { transform: "rotate(-9deg)", offset: 0.35 },
            { transform: "rotate(0deg)" },
          ],
          { duration: 160, easing: "ease-out" },
        );
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  async function spin() {
    if (spinning || wonPrize) return;
    setSpinning(true);
    setError("");
    try {
      const response = await fetch(`/api/cards/${encodeURIComponent(serial)}/spin`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-card-token": token },
        body: "{}",
        cache: "no-store",
      });
      const data = (await response.json()) as { prize?: string; error?: string };

      // If 409 returns an existing server prize, show it directly without spinning.
      if (response.status === 409 && data.prize) {
        setWonPrize(data.prize);
        setSpinning(false);
        return;
      }
      if (!response.ok || !data.prize) {
        throw new Error(data.error || "The wheel did not spin.");
      }

      const chosen = data.prize;
      const from = angleRef.current;
      const end = computeEndAngle(chosen, from);

      if (prefersReducedMotion()) {
        angleRef.current = end % 360;
        if (wheelRef.current) wheelRef.current.style.transform = `rotate(${angleRef.current}deg)`;
        setWonPrize(chosen);
        stageRef.current?.animate([{ opacity: 0.35 }, { opacity: 1 }], {
          duration: 200,
          easing: EASE_OUT,
        });
        setSpinning(false);
        setTimeout(() => router.refresh(), 500);
        return;
      }

      const wheel = wheelRef.current;
      if (wheel) {
        const anim = wheel.animate(
          [{ transform: `rotate(${from}deg)` }, { transform: `rotate(${end}deg)` }],
          { duration: 4200, easing: EASE_WHEEL, fill: "forwards" },
        );
        tickPointerDuring(anim, from);
        await anim.finished;
        angleRef.current = end % 360;
        wheel.style.transform = `rotate(${angleRef.current}deg)`;
        anim.cancel();
      }

      setWonPrize(chosen);
      requestAnimationFrame(() => {
        resultRef.current?.animate(
          [
            { opacity: 0, transform: "translateY(6px)" },
            { opacity: 1, transform: "translateY(0px)" },
          ],
          { duration: 320, easing: EASE_OUT, fill: "forwards" },
        );
      });
      setSpinning(false);
      setTimeout(() => router.refresh(), 1200);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "The wheel did not spin.");
      setSpinning(false);
    }
  }

  return (
    <div
      ref={stageRef}
      className="rounded-[24px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-5 shadow-[var(--kept-shadow-sm)]"
    >
      <div className="relative mx-auto my-1 h-[240px] w-[240px]">
        {/* Top pointer */}
        <svg
          ref={pointerRef}
          viewBox="0 0 26 32"
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 -top-2.5 z-[4] h-8 w-[26px] -ml-[13px] origin-[50%_20%]"
        >
          <path d="M13 30 L3 6 Q13 0 23 6 Z" fill="#111612" stroke="#ffffff" strokeWidth="2" />
        </svg>

        {/* Wheel */}
        <div
          ref={wheelRef}
          className="absolute inset-0 rounded-full shadow-[0_18px_36px_-18px_rgba(17,22,18,0.45)]"
        >
          <svg viewBox="0 0 300 300" aria-hidden="true" className="block h-full w-full">
            {segments.map((label, i) => {
              const a0 = i * segDeg;
              const a1 = (i + 1) * segDeg;
              const [x0, y0] = polar(150, 150, 144, a0);
              const [x1, y1] = polar(150, 150, 144, a1);
              const fill = i % 2 === 1 ? "#2A2B31" : bgColor;
              const mid = a0 + segDeg / 2;
              const left = mid > 180;
              const lines = splitPrizeLabel(label);
              const ordered = left ? [...lines].reverse() : lines;
              const anchor = left ? "start" : "end";
              const tx = left ? 22 : 278;

              return (
                <g key={`${label}-${i}`}>
                  <path
                    d={`M150 150 L${x0} ${y0} A144 144 0 ${segDeg > 180 ? 1 : 0} 1 ${x1} ${y1} Z`}
                    fill={fill}
                  />
                  <g transform={`rotate(${left ? mid + 90 : mid - 90} 150 150)`}>
                    <text
                      x={tx}
                      y={150}
                      textAnchor={anchor}
                      fontFamily="var(--kept-font-sans)"
                      fontWeight="700"
                      fontSize="12"
                      fill={i % 2 === 1 ? "#F2F2F0" : accentColor}
                    >
                      {ordered.map((line, lineIdx) => (
                        <tspan
                          key={lineIdx}
                          x={tx}
                          dy={lineIdx > 0 ? 14 : ordered.length > 1 ? -4 : 4}
                        >
                          {line}
                        </tspan>
                      ))}
                    </text>
                  </g>
                </g>
              );
            })}
            <circle cx="150" cy="150" r="146" fill="none" stroke={accentColor} strokeWidth="6" />
          </svg>
        </div>

        {/* Center hub */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 z-[3] grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] text-[18px]"
          style={{ backgroundColor: bgColor, borderColor: accentColor, color: accentColor }}
        >
          ★
        </div>
      </div>

      {wonPrize ? (
        <div
          ref={resultRef}
          role="status"
          className="mt-4 rounded-[16px] border border-[#cfe9bf] bg-[var(--kept-green-soft)] p-4 text-center"
        >
          <div className="text-[13px] font-bold text-[var(--kept-ink-muted)]">You won</div>
          <div className="mt-0.5 text-[22px] font-extrabold tracking-tight text-[var(--kept-ink)]">
            {wonPrize}
          </div>
          <p className="mt-1 m-0 text-[13px] text-[var(--kept-ink-muted)]">
            Show this screen at the counter. The staff will hand it over.
          </p>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={spin}
            disabled={spinning}
            aria-busy={spinning}
            className="kept-btn kept-btn-primary kept-btn-lg mt-4 w-full"
          >
            {spinning ? "Spinning…" : "Spin the wheel"}
          </button>
          <p className="mt-2 m-0 text-center text-[13px] text-[var(--kept-ink-muted)]">
            One spin for this full card. Every spin wins a prize.
          </p>
        </>
      )}

      {error ? (
        <Alert variant="error" className="mt-3">
          {error}
        </Alert>
      ) : null}
    </div>
  );
}
