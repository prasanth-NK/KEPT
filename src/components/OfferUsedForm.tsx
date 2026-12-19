"use client";

import { useActionState } from "react";
import { markUsedAction } from "@/app/counter/offers/actions";
import { emptyFormState } from "@/lib/forms";

export default function OfferUsedForm({ disabled }: { disabled: boolean }) {
  const [state, action, pending] = useActionState(markUsedAction, emptyFormState);

  return (
    <form action={action} className="mt-4 border-t border-line pt-4">
      <div className="text-[10.5px] uppercase tracking-[0.2em] text-muted">Mark used</div>
      <div className="mt-2 flex gap-2">
        <input
          name="memberCode"
          required
          maxLength={8}
          placeholder="Member code"
          className="min-w-0 flex-1 rounded-xl border border-line bg-ink px-3.5 py-2.5 font-mono text-[14px] uppercase text-paper outline-none focus:border-lime/60"
        />
        <button
          type="submit"
          disabled={pending || disabled}
          className="shrink-0 rounded-full bg-lime px-3.5 py-2.5 text-[13px] font-medium text-shopink transition hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "Saving…" : "Mark used"}
        </button>
      </div>

      {state.error ? <p role="alert" className="mt-2 text-[13px] text-danger">{state.error}</p> : null}
      {state.ok ? <p className="mt-2 text-[13px] text-success">{state.ok}</p> : null}
    </form>
  );
}
