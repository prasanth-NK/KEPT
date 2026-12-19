"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createOfferAction } from "@/app/counter/offers/actions";
import { emptyFormState } from "@/lib/forms";

export default function OfferForm({ defaultEnd, hasActive }: { defaultEnd: string; hasActive: boolean }) {
  const [state, action, pending] = useActionState(createOfferAction, emptyFormState);
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      setTitle("");
      setDetails("");
    }
  }, [state.ok]);

  return (
    <form ref={formRef} action={action} className="rounded-[24px] border border-shopink/10 bg-surface p-6">
      <div className="text-[10.5px] uppercase tracking-[0.2em] text-muted">New offer</div>

      {hasActive ? (
        <p className="mt-2 rounded-xl border border-warning/30 bg-warning-bg px-3 py-2 text-[13px] leading-relaxed text-warning">
          One offer is live. End it before you create another.
        </p>
      ) : null}

      <div className="mt-3 grid gap-3">
        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Title</span>
          <input
            name="title"
            required
            maxLength={60}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Free cookie with any coffee"
            className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
          />
        </label>

        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Details</span>
          <textarea
            name="details"
            required
            rows={2}
            maxLength={140}
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            placeholder="Show this card before you order. One per visit."
            className="mt-1.5 w-full resize-none rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] leading-relaxed outline-none focus:border-lime/60"
          />
        </label>

        <div className="rounded-[18px] border border-shopink/12 bg-shopink p-3.5 text-wall">
          <div className="flex items-center justify-between font-mono text-[9.5px] uppercase tracking-[0.16em] text-wall/65">
            <span>Customer card preview</span>
            <span className="text-lime">Live offer</span>
          </div>
          <div className="mt-2 rounded-[12px] bg-sheet px-3.5 py-2.5 text-shopink">
            <div className="font-display text-[14px] font-medium leading-snug">
              {title.trim() || "Free cookie with any coffee"}
            </div>
            <p className="mt-0.5 text-[12px] text-quiet">
              {details.trim() || "Show this card before you order. One per visit."}
            </p>
          </div>
        </div>

        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Last day</span>
          <input
            name="endsOn"
            type="date"
            required
            defaultValue={defaultEnd}
            className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
          />
        </label>

        <label className="flex items-center gap-2.5 rounded-xl border border-line bg-ink px-3.5 py-2.5">
          <input
            type="checkbox"
            name="announce"
            defaultChecked
            className="h-4 w-4 accent-lime"
          />
          <span className="text-[14px] text-shopink">Tell everyone now</span>
        </label>
      </div>

      {state.error ? <p role="alert" className="mt-3 text-[13.5px] text-danger">{state.error}</p> : null}
      {state.ok ? <p className="mt-3 text-[13.5px] text-success">{state.ok}</p> : null}

      <button
        type="submit"
        disabled={pending}
        className="press mt-4 rounded-full bg-lime px-4 py-3 text-[14px] font-medium text-shopink transition hover:brightness-105 disabled:opacity-50"
      >
        {pending ? "Creating…" : "Create offer"}
      </button>
    </form>
  );
}
