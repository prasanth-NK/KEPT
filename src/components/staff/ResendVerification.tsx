"use client";

import { useActionState } from "react";
import { resendVerificationAction } from "@/app/staff/actions";
import { emptyFormState } from "@/lib/forms";

export default function ResendVerification() {
  const [state, action, pending] = useActionState(resendVerificationAction, emptyFormState);

  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <button
        type="submit"
        disabled={pending}
        className="rounded-full border border-shopink/20 bg-surface px-3 py-1.5 text-[11.5px] font-medium text-shopink transition hover:border-shopink/40 disabled:opacity-50"
      >
        {pending ? "Sending…" : "Resend email"}
      </button>
      {state.ok ? <span className="text-[11.5px] text-success">{state.ok}</span> : null}
      {state.error ? <span className="text-[11.5px] text-danger">{state.error}</span> : null}
    </form>
  );
}
