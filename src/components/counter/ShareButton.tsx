"use client";

import { useState } from "react";

/** Share the join link. If the share sheet is closed or missing, copy it instead. */
export default function ShareButton({ url }: { url: string }) {
  const [label, setLabel] = useState("Share it");

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Join our card", url });
        return;
      } catch {
        // A closed share sheet is not a failure. Try the clipboard below.
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setLabel("Link copied");
    } catch {
      setLabel("Copy failed");
    }
    setTimeout(() => setLabel("Share it"), 3000);
  }

  return (
    <>
      <button
        type="button"
        onClick={share}
        className="press inline-flex min-h-12 items-center justify-center rounded-full bg-lime px-4 text-[12.5px] font-semibold text-shopink transition hover:bg-accent-hover"
      >
        {label}
      </button>
      <span role="status" className="sr-only">
        {label === "Share it" ? "" : label}
      </span>
    </>
  );
}
