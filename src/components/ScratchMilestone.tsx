"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Props = {
  serial: string;
  token: string;
  shopName: string;
  reward: string;
  visits: number;
  eligibleForBonus?: boolean;
};

/**
 * Interactive milestone scratch-to-reveal perk card shown to returning regulars.
 * Unlocks a real +1 bonus stamp on eligible stamp/spin cards.
 */
export default function ScratchMilestone({
  serial,
  token,
  shopName,
  reward,
  visits,
  eligibleForBonus = false,
}: Props) {
  const router = useRouter();
  const [revealed, setRevealed] = useState(false);
  const [bonusGranted, setBonusGranted] = useState(false);
  const [busy, setBusy] = useState(false);

  async function reveal() {
    if (revealed || busy) return;
    setBusy(true);
    setRevealed(true);
    try {
      const res = await fetch(
        `/api/cards/${encodeURIComponent(serial)}/scratch?token=${encodeURIComponent(token)}`,
        { method: "POST" },
      );
      const body = (await res.json().catch(() => ({}))) as { bonusGranted?: boolean };
      if (body.bonusGranted) {
        setBonusGranted(true);
        router.refresh();
      }
    } catch {
      // Reveal stays open locally even if offline.
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-[24px] border border-shopink/15 bg-sheet p-5 shadow-[0_16px_38px_-26px_rgba(20,20,16,0.18)]">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-bottledeep">
          <span className="h-1.5 w-1.5 rounded-full bg-lime" aria-hidden="true" />
          Regular milestone · {visits} visits
        </span>
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
          {revealed ? "Unlocked" : "Tap to scratch"}
        </span>
      </div>

      {revealed ? (
        <div className="mt-3 rounded-[16px] border border-lime bg-lime/20 p-4 text-center">
          <div className="font-display text-[19px] font-semibold tracking-[-0.02em] text-shopink">
            {bonusGranted ? "+1 Bonus Stamp Added!" : `You're a ${shopName} regular!`}
          </div>
          <p className="mt-1 text-[12.5px] text-quiet">
            {bonusGranted
              ? `Your loyalty card just jumped closer to ${reward}.`
              : `Every scan brings ${reward} closer — thank you for coming back.`}
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={reveal}
          className="press relative mt-3 flex w-full cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[16px] border border-white/15 bg-shopink px-4 py-6 text-wall transition hover:scale-[1.01]"
          style={{
            backgroundImage:
              "repeating-linear-gradient(135deg, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 8px, transparent 8px, transparent 16px)",
          }}
        >
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-lime">
            {eligibleForBonus ? "Win +1 Bonus Stamp" : "Bonus Scratch Card"}
          </span>
          <span className="mt-1 font-display text-[18px] font-medium">
            Tap to scratch &amp; reveal
          </span>
        </button>
      )}
    </div>
  );
}
