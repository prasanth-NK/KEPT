"use client";

import { useActionState } from "react";
import { acceptInviteAction } from "@/app/staff/actions";
import { emptyFormState } from "@/lib/forms";

export default function InviteForm({
  token,
  email,
  role,
  shopName,
}: {
  token: string;
  email: string;
  role: string;
  shopName: string;
}) {
  const [state, action, pending] = useActionState(acceptInviteAction, emptyFormState);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />

      <div className="rounded-xl border border-line bg-bg px-3.5 py-3 text-[12.5px] leading-relaxed text-muted">
        <span className="text-paper">{shopName}</span>
        <br />
        {email} · {role}
      </div>

      <label className="block">
        <span className="text-[11px] uppercase tracking-[0.18em] text-muted">Your name</span>
        <input
          name="name"
          required
          maxLength={60}
          autoComplete="name"
          className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-3 text-[14px] text-paper outline-none transition focus:border-lime/60"
        />
      </label>

      <label className="block">
        <span className="text-[11px] uppercase tracking-[0.18em] text-muted">Password</span>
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
        {pending ? "Joining…" : "Join the team"}
      </button>
    </form>
  );
}
