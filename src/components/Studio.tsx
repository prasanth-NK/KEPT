"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Spring, prefersReducedMotion } from "@/lib/motion/spring";
import type { CardState } from "@/lib/pass/types";

type Props = {
  serial: string;
  card: CardState;
  googleReady: boolean;
};

export default function Studio({ serial, card: initialCard, googleReady }: Props) {
  const router = useRouter();
  const [card, setCard] = useState<CardState>(initialCard);
  const [busy, setBusy] = useState<"stamp" | "reset" | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  // The pass is a physical object: it leans a little towards the pointer and reflects specular glare.
  const passRef = useRef<HTMLDivElement | null>(null);
  const glareRef = useRef<HTMLDivElement | null>(null);
  const leanRef = useRef<{ x: Spring; y: Spring } | null>(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    if (window.matchMedia("(pointer: coarse)").matches) return;

    const el = passRef.current;
    if (!el) return;

    const render = () => {
      el.style.transform = `rotateX(${y.current}deg) rotateY(${x.current}deg)`;
    };
    const x = new Spring(0, { response: 0.34, damping: 0.86 }, render);
    const y = new Spring(0, { response: 0.34, damping: 0.86 }, render);
    leanRef.current = { x, y };

    return () => {
      x.stop();
      y.stop();
      leanRef.current = null;
    };
  }, []);

  const total = Math.max(1, card.stampsNeeded);
  const earned = Math.max(0, Math.min(card.stamps, total));
  const remaining = total - earned;
  const ready = remaining === 0;

  async function act(kind: "stamp" | "reset") {
    if (busy) return;
    setBusy(kind);
    setError("");
    setNote("");

    const previous = card;
    setCard({ ...card, stamps: kind === "stamp" ? Math.min(earned + 1, total) : 3 });

    if (!serial) {
      setNote(kind === "reset" ? "Demo card reset." : "Stamp added.");
      setBusy(null);
      return;
    }

    try {
      const response = await fetch(`/api/demo/${kind}`, { method: "POST" });
      if (response.status === 404) {
        // Production builds disable /api/demo/* mutation endpoints; keep the interactive preview working client-side.
        setNote(kind === "reset" ? "Demo card reset." : "Stamp added.");
        return;
      }
      const data = await response.json();
      if (!response.ok) throw new Error(data?.message ?? "The request failed");

      setCard(data.card as CardState);
      setNote(kind === "reset" ? "Demo card reset." : "Stamp added.");
      router.refresh();
    } catch {
      setCard(previous);
      setError("The demo could not update. Try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div style={{ perspective: "1200px" }}>
      <div
        ref={passRef}
        className="[transform-style:preserve-3d] [will-change:transform]"
        onPointerMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const px = (event.clientX - rect.left) / rect.width - 0.5;
          const py = (event.clientY - rect.top) / rect.height - 0.5;

          const glare = glareRef.current;
          if (glare) {
            const gx = ((px + 0.5) * 100).toFixed(1);
            const gy = ((py + 0.5) * 100).toFixed(1);
            glare.style.opacity = "1";
            glare.style.background = `radial-gradient(circle 220px at ${gx}% ${gy}%, rgba(255,255,255,0.16), transparent 65%)`;
          }

          const lean = leanRef.current;
          if (!lean) return;
          lean.y.to(px * 7);
          lean.x.to(-py * 6);
        }}
        onPointerLeave={() => {
          if (glareRef.current) glareRef.current.style.opacity = "0";
          leanRef.current?.x.to(0);
          leanRef.current?.y.to(0);
        }}
      >
        <div
          className="relative overflow-hidden rounded-[26px] border border-white/10 p-6 sm:p-7"
          style={{
            background: card.colors.background,
            color: card.colors.foreground,
            boxShadow:
              "0 34px 70px -34px rgba(20,22,15,0.52), inset 0 1px 0 rgba(255,255,255,0.1)",
          }}
        >
          <div
            ref={glareRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300"
          />
          <div
            className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full blur-2xl"
            style={{ background: card.colors.accent, opacity: 0.14 }}
          />

          <div className="relative flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className="grid h-8 w-8 place-items-center rounded-full"
                style={{ background: card.colors.accent }}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ background: card.colors.background }}
                />
              </span>
              <div>
                <span className="block text-[13.5px] font-medium tracking-tight">{card.shopName}</span>
                <span className="block font-mono text-[9.5px] uppercase tracking-[0.16em] opacity-65">
                  Loyalty pass
                </span>
              </div>
            </div>
            <span className="rounded-full border border-current/20 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.18em] opacity-80">
              {ready ? "Ready" : "Active"}
            </span>
          </div>

          <div className="relative mt-8 flex items-end justify-between gap-4">
            <div>
              <div className="font-mono text-[9.5px] uppercase tracking-[0.2em] opacity-70">Stamps</div>
              <div className="mt-1 font-display text-[36px] font-semibold leading-none tracking-[-0.04em] tabular-nums">
                {earned}
                <span className="ml-1.5 text-[15px] font-normal tracking-normal opacity-70">
                  of {total}
                </span>
              </div>
            </div>
            <div className="text-right">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.2em] opacity-70">To go</div>
              <div className="mt-1 text-[13.5px] font-medium">
                {ready ? "Reward ready" : `${remaining} visits`}
              </div>
            </div>
          </div>

          <div className="relative mt-6 flex flex-wrap gap-2">
            {Array.from({ length: total }).map((_, index) => {
              const filled = index < earned;
              const isLatest = filled && index === earned - 1;
              return (
                <span
                  key={`${index}-${filled ? "on" : "off"}`}
                  className="relative h-[23px] w-[23px] rounded-full transition-all duration-300"
                  style={{
                    background: filled ? card.colors.accent : "transparent",
                    border: filled
                      ? "none"
                      : "1.5px solid color-mix(in srgb, currentColor 28%, transparent)",
                    transform: isLatest ? "scale(1.08)" : "scale(1)",
                  }}
                >
                  {isLatest ? (
                    <span
                      aria-hidden="true"
                      className="anim-stamp-ring pointer-events-none absolute inset-0 rounded-full border"
                      style={{ borderColor: card.colors.accent }}
                    />
                  ) : null}
                </span>
              );
            })}
          </div>

          <div
            className="relative mt-7 flex items-end justify-between border-t pt-4"
            style={{ borderColor: "color-mix(in srgb, currentColor 14%, transparent)" }}
          >
            <div>
              <div className="font-mono text-[9.5px] uppercase tracking-[0.2em] opacity-70">Reward</div>
              <div className="mt-1 text-[13px] font-medium">{card.reward}</div>
            </div>
            <div className="text-right font-mono text-[10.5px] opacity-75">{card.memberCode}</div>
          </div>
        </div>
      </div>

      <div className={`mt-4 grid gap-2.5 ${googleReady ? "sm:grid-cols-2" : ""}`}>
        <a
          href={`/api/passes/${serial}`}
          className="press flex items-center justify-center rounded-full bg-lime px-4 py-3 text-[14px] font-semibold text-shopink transition hover:bg-accent-hover"
        >
          Add to Apple Wallet
        </a>

        {googleReady ? (
          <a
            href={`/api/wallet/google/${serial}`}
            className="press flex items-center justify-center rounded-full border border-shopink/20 bg-wall/45 px-4 py-3 text-[14px] font-medium text-shopink transition hover:border-shopink/50"
          >
            Add to Google Wallet
          </a>
        ) : null}
      </div>

      <div className="mt-2.5 grid gap-2.5 sm:grid-cols-[1fr_auto]">
        <button
          type="button"
          onClick={() => act("stamp")}
          disabled={busy !== null || ready}
          className="press rounded-full bg-shopink px-4 py-3 text-[14px] font-medium text-wall transition hover:bg-shopink/90 disabled:cursor-not-allowed disabled:bg-mint disabled:text-muted"
        >
          {busy === "stamp" ? "Stamping…" : ready ? "Reward ready" : "Add a stamp"}
        </button>
        <button
          type="button"
          onClick={() => act("reset")}
          disabled={busy !== null}
          className="press rounded-full border border-shopink/20 px-4 py-3 text-[14px] text-quiet transition hover:border-shopink/45 hover:text-shopink disabled:opacity-40"
        >
          Start again
        </button>
      </div>

      <div aria-live="polite" className="mt-2.5 min-h-[20px] font-mono text-[12px] leading-relaxed">
        {error ? <span className="text-stamp">{error}</span> : <span className="text-quiet">{note || "Click Add a stamp to test live pass updates."}</span>}
      </div>
    </div>
  );
}
