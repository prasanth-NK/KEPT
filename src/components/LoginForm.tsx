"use client";

import { useActionState } from "react";
import { loginAction } from "@/app/counter/actions";
import type { LoginState } from "@/lib/forms";

const initial: LoginState = { error: "" };

export default function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, initial);

  return (
    <form action={action} className="space-y-4">
      <label className="block">
        <span className="text-[11px] uppercase tracking-[0.18em] text-muted">Email</span>
        <input
          name="email"
          type="email"
          required
          autoComplete="username"
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? "login-error" : undefined}
          className="mt-1.5 w-full rounded-xl border border-shopink/18 bg-wall/70 px-3.5 py-3 text-[14px] text-shopink outline-none transition focus:border-shopink focus:bg-sheet"
        />
      </label>

      <label className="block">
        <span className="text-[11px] uppercase tracking-[0.18em] text-muted">Password</span>
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className="mt-1.5 w-full rounded-xl border border-shopink/18 bg-wall/70 px-3.5 py-3 text-[14px] text-shopink outline-none transition focus:border-shopink focus:bg-sheet"
        />
      </label>

      {state.error ? (
        <p id="login-error" role="alert" className="text-[12.5px] leading-relaxed text-danger">
          {state.error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="press w-full rounded-full bg-lime px-4 py-3 text-[14px] font-semibold text-shopink transition hover:bg-accent-hover disabled:opacity-50"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
