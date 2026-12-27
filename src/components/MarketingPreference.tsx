"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  updateMarketingPreferenceAction,
  type MarketingPreferenceState,
} from "@/app/card/[serial]/[token]/actions";
import { MARKETING_CONSENT } from "@/lib/marketing-consent-shared";

export default function MarketingPreference({
  serial,
  token,
  shopName,
  initialOptedIn,
}: {
  serial: string;
  token: string;
  shopName: string;
  initialOptedIn: boolean;
}) {
  const initial: MarketingPreferenceState = {
    optedIn: initialOptedIn,
    saved: false,
    error: "",
  };
  const [state, action, pending] = useActionState(updateMarketingPreferenceAction, initial);
  const nextOptedIn = !state.optedIn;

  return (
    <section className="rounded-[24px] border border-shopink/14 bg-sheet p-5">
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
          Messages from {shopName}
        </span>
        <span
          className={
            state.optedIn
              ? "rounded-full bg-lime px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-shopink"
              : "rounded-full border border-shopink/15 bg-wall px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-quiet"
          }
        >
          {state.optedIn ? "On" : "Off"}
        </span>
      </div>

      <p className="mt-2 text-[12.5px] leading-relaxed text-quiet">
        {MARKETING_CONSENT.label(shopName)}{" "}
        <Link
          href="/privacy"
          className="whitespace-nowrap underline decoration-shopink/30 underline-offset-2 hover:text-shopink"
        >
          Privacy policy
        </Link>
      </p>

      <form action={action} className="mt-3">
        <input type="hidden" name="serial" value={serial} />
        <input type="hidden" name="token" value={token} />
        <input type="hidden" name="optedIn" value={nextOptedIn ? "1" : "0"} />
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending}
          className={
            state.optedIn
              ? "rounded-full border border-shopink/20 bg-wall px-4 py-2 text-[12.5px] font-medium text-shopink transition hover:border-shopink/40 disabled:opacity-50"
              : "press rounded-full bg-lime px-4 py-2 text-[12.5px] font-semibold text-shopink transition hover:bg-accent-hover disabled:opacity-50"
          }
        >
          {pending
            ? "Saving…"
            : state.optedIn
              ? "Turn off messages"
              : "Turn on messages"}
        </button>
      </form>

      {state.saved ? (
        <p role="status" className="mt-2 text-[11.5px] text-bottledeep">
          {state.optedIn
            ? "Saved. You will receive offers, news and rating requests."
            : "Saved. Marketing messages and rating requests are off."}
        </p>
      ) : null}

      {state.error ? (
        <p role="alert" className="mt-2 text-[11.5px] text-danger">
          {state.error}
        </p>
      ) : null}
    </section>
  );
}
