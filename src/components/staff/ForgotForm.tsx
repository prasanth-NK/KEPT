"use client";

import { useActionState } from "react";
import { forgotPasswordAction } from "@/app/staff/actions";
import { emptyFormState } from "@/lib/forms";

export default function ForgotForm() {
  const [state, action, pending] = useActionState(forgotPasswordAction, emptyFormState);

  return (
    <form action={action} className="space-y-4">
      <label className="block">
        <span className="text-[11px] uppercase tracking-[0.18em] text-muted">Email</span>
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-3 text-[14px] text-paper outline-none transition focus:border-lime/60"
        />
      </label>

      {state.error ? (
        <p role="alert" className="text-[12.5px] leading-relaxed text-danger">
          {state.error}
        </p>
      ) : null}
      {state.ok ? (
        <p role="status" className="text-[12.5px] leading-relaxed text-success">
          {state.ok}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="w-full rounded-full bg-lime px-4 py-3 text-[14px] font-semibold text-shopink transition hover:brightness-105 disabled:opacity-50"
      >
        {pending ? "Sending…" : "Send reset link"}
      </button>
    </form>
  );
}
