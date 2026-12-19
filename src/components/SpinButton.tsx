"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function SpinButton({ serial, token }: { serial: string; token: string }) {
  const [prize, setPrize] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function spin() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/cards/${encodeURIComponent(serial)}/spin`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-card-token": token },
        body: "{}",
        cache: "no-store",
      });
      const data = (await response.json()) as { prize?: string; error?: string };
      if (!response.ok && !data.prize) throw new Error(data.error || "The wheel did not spin.");
      setPrize(data.prize ?? "");
      if (data.prize) {
        setTimeout(() => router.refresh(), 600);
      }
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "The wheel did not spin.");
    } finally {
      setBusy(false);
    }
  }

  if (prize) {
    return (
      <div className="rounded-2xl border border-lime/40 bg-lime/10 p-5 text-center">
        <div className="text-[10px] uppercase tracking-[0.2em] font-semibold text-shopink">You won</div>
        <div className="mt-1 text-[23px] leading-snug text-paper">{prize}</div>
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
          Show this screen at the counter. The staff will hand it over.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-lime/30 bg-panel/60 p-4">
      <div className="relative mx-auto mb-4 h-36 w-36">
        <div
          aria-hidden
          className={`h-full w-full rounded-full border-4 border-lime/25 transition-transform duration-700 ${busy ? "animate-spin" : ""}`}
          style={{
            background:
              "conic-gradient(var(--ds-accent) 0deg 45deg, var(--ds-surface-sunken) 45deg 90deg, var(--ds-accent) 90deg 135deg, var(--ds-surface-sunken) 135deg 180deg, var(--ds-accent) 180deg 225deg, var(--ds-surface-sunken) 225deg 270deg, var(--ds-accent) 270deg 315deg, var(--ds-surface-sunken) 315deg 360deg)",
          }}
        />
        <div className="absolute inset-0 grid place-items-center">
          <span className="grid h-9 w-9 place-items-center rounded-full border border-lime bg-lime font-mono text-[11px] text-shopink">
            ★
          </span>
        </div>
        <span className="absolute -top-1 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-l border-t border-lime/40 bg-ink" />
      </div>
      <button
        type="button"
        onClick={spin}
        disabled={busy}
        aria-busy={busy}
        className="w-full rounded-full bg-lime px-4 py-3.5 text-[14px] font-semibold text-shopink transition hover:brightness-105 disabled:opacity-50"
      >
        {busy ? "Spinning…" : "Spin the wheel"}
      </button>
      <p className="mt-2 text-center text-[11px] text-muted">
        One spin for this full card. Every spin wins a prize.
      </p>
      {error ? (
        <p role="alert" className="mt-2 text-center text-[11.5px] text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
