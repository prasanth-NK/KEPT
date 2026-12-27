"use client";

import { useState } from "react";

/** Share the join link. If the share sheet is closed or missing, copy it instead. */
export default function ShareButton({
  url,
  defaultLabel = "Share it",
  className = "kept-btn kept-btn-primary kept-btn-sm",
}: {
  url: string;
  defaultLabel?: string;
  className?: string;
}) {
  const [label, setLabel] = useState(defaultLabel);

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
    setTimeout(() => setLabel(defaultLabel), 3000);
  }

  return (
    <>
      <button type="button" onClick={share} className={className}>
        {label}
      </button>
      <span role="status" className="sr-only">
        {label === defaultLabel ? "" : label}
      </span>
    </>
  );
}
