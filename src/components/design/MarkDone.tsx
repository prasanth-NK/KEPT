"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function MarkDone({ id, inboxKey }: { id: string; inboxKey: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function mark() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/design/inbox", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, key: inboxKey }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.ok) {
        throw new Error(body.error || "Could not mark it done.");
      }
      router.refresh();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not mark it done.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => void mark()}
        disabled={busy}
        className="rounded-full bg-lime px-3 py-1.5 text-[11.5px] font-semibold text-shopink transition hover:bg-accent-hover disabled:opacity-50"
      >
        {busy ? "Marking…" : "Mark done"}
      </button>
      {error ? <span className="text-[11px] text-danger">{error}</span> : null}
    </span>
  );
}
