"use client";

import { useActionState } from "react";
import { inviteStaffAction } from "@/app/counter/team/actions";
import { emptyFormState } from "@/lib/forms";

export default function StaffForm({ canAdd }: { canAdd: boolean }) {
  const [state, action, pending] = useActionState(inviteStaffAction, emptyFormState);

  if (!canAdd) {
    return (
      <p className="mt-4 rounded-[36px] bg-surface p-5 text-[14px] text-muted">
        Only the owner can invite staff.
      </p>
    );
  }

  return (
    <form action={action} className="mt-4 rounded-[50px] bg-surface p-6">
      <div className="text-[10.5px] uppercase tracking-[0.2em] text-muted">Invite a login</div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Email</span>
          <input
            name="email"
            type="email"
            required
            autoComplete="off"
            placeholder="name@yourshop.com"
            className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
          />
        </label>

        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Role</span>
          <select
            name="role"
            defaultValue="staff"
            className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
          >
            <option value="staff">Staff — visits only</option>
            <option value="manager">Manager — shop settings</option>
          </select>
        </label>
      </div>

      {state.error ? <p role="alert" className="mt-3 text-[13.5px] text-danger">{state.error}</p> : null}
      {state.ok ? <p className="mt-3 text-[13.5px] text-success">{state.ok}</p> : null}

      <button
        type="submit"
        disabled={pending}
        className="mt-4 rounded-full bg-lime px-4 py-3 text-[14px] font-medium text-shopink transition hover:brightness-105 disabled:opacity-50"
      >
        {pending ? "Sending…" : "Send invite"}
      </button>
      <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
        They get an email link and set their own name and password. The link expires in 7 days.
      </p>
    </form>
  );
}
