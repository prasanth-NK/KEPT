"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function DeleteCustomerButton({
  serial,
  memberName,
}: {
  serial: string;
  memberName: string;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onDelete() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/counter/customers/delete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ serial }),
      });
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!response.ok || !data.ok) {
        setError(data.error || "Could not delete this customer.");
        setBusy(false);
        return;
      }
      router.refresh();
    } catch {
      setError("Could not delete this customer.");
      setBusy(false);
    }
  }

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => {
          setError(null);
          setConfirming(true);
        }}
        className="text-[12.5px] text-muted underline decoration-line underline-offset-4 transition hover:text-paper"
      >
        Delete customer
      </button>
    );
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-[12.5px]">
      <span className="text-muted">Remove {memberName || "this card"}?</span>
      <button
        type="button"
        disabled={busy}
        onClick={onDelete}
        className="rounded-full border border-red-400/40 bg-red-500/15 px-2.5 py-0.5 font-medium text-red-200 transition hover:bg-red-500/25 disabled:opacity-50"
      >
        {busy ? "Removing…" : "Confirm remove"}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setConfirming(false);
          setError(null);
        }}
        className="text-muted underline decoration-line underline-offset-4 transition hover:text-paper disabled:opacity-50"
      >
        Cancel
      </button>
      {error ? <span className="text-red-300">{error}</span> : null}
    </span>
  );
}
