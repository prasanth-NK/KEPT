"use client";

import { useActionState, useState } from "react";
import { deleteCardAction, type DeleteState } from "@/app/card/[serial]/[token]/actions";

const initial: DeleteState = { ok: false, error: "" };

export default function DeleteCard({ serial, token }: { serial: string; token: string }) {
  const [state, action, pending] = useActionState(deleteCardAction, initial);
  const [confirmed, setConfirmed] = useState(false);

  if (state.ok) {
    return (
      <div
        role="status"
        className="mt-4 rounded-2xl border border-line bg-panel/40 p-4"
      >
        <div className="text-[13.5px] font-medium">Your card is deleted.</div>
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
          The shop can no longer see it. Remove the pass from Apple Wallet or Google
          Wallet too. If you come back, you can join again from the poster.
        </p>
      </div>
    );
  }

  return (
    <details className="mt-4 rounded-2xl border border-line bg-panel/40 p-4">
      <summary className="cursor-pointer text-[12px] text-muted transition hover:text-paper">
        Delete my card
      </summary>
      <form action={action} className="mt-3">
        <input type="hidden" name="serial" value={serial} />
        <input type="hidden" name="token" value={token} />
        <p className="text-[11.5px] leading-relaxed text-muted">
          This removes your stamps, points, visits and rewards from this shop. It cannot be
          undone. The shop keeps its own records, but it will no longer see your card.
        </p>
        <label className="mt-3 flex items-start gap-2 text-[11.5px] leading-relaxed">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
            className="mt-0.5"
          />
          <span>I understand that this cannot be undone.</span>
        </label>
        {state.error ? (
          <p role="alert" className="mt-2 text-[11.5px] leading-relaxed text-danger">
            {state.error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={!confirmed || pending}
          className="mt-3 rounded-full border border-danger/30 px-3.5 py-2 text-[12px] font-medium text-danger transition hover:border-danger/60 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? "Deleting…" : "Delete this card"}
        </button>
      </form>
    </details>
  );
}
