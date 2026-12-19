"use client";

import { useActionState } from "react";
import { resetPasswordAction } from "@/app/staff/actions";
import { emptyFormState } from "@/lib/forms";

export default function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPasswordAction, emptyFormState);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />

      <label className="block">
        <span className="text-[11px] uppercase tracking-[0.18em] text-muted">New password</span>
        <input
          name="password"
          type="password"
          required
          minLength={8}
          maxLength={200}
          autoComplete="new-password"
          className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-3 text-[14px] text-paper outline-none transition focus:border-lime/60"
        />
      </label>

      <label className="block">
        <span className="text-[11px] uppercase tracking-[0.18em] text-muted">Type it again</span>
        <input
          name="confirm"
          type="password"
          required
          minLength={8}
          maxLength={200}
          autoComplete="new-password"
          className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-3 text-[14px] text-paper outline-none transition focus:border-lime/60"
        />
      </label>

      {state.error ? (
        <p role="alert" className="text-[12.5px] leading-relaxed text-danger">
          {state.error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="w-full rounded-full bg-lime px-4 py-3 text-[14px] font-semibold text-shopink transition hover:brightness-105 disabled:opacity-50"
      >
        {pending ? "Saving…" : "Set a new password"}
      </button>
    </form>
  );
}
