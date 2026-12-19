"use client";

import { useRef, useState } from "react";

export default function CopyLink({ url }: { url: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Copied");
      setTimeout(() => setMessage(""), 2500);
    } catch {
      inputRef.current?.select();
      setMessage("Select and copy");
    }
  }

  return (
    <div className="mt-2">
      <div className="flex gap-2">
        <input
          ref={inputRef}
          readOnly
          value={url}
          onFocus={(event) => event.currentTarget.select()}
          className="min-w-0 flex-1 rounded-lg border border-line bg-ink px-2.5 py-2 font-mono text-[12px] text-muted outline-none"
        />
        <button
          type="button"
          onClick={copy}
          className="shrink-0 rounded-full bg-lime px-3 py-2 text-[12.5px] font-medium text-shopink transition hover:bg-accent-hover"
        >
          {message || "Copy"}
        </button>
      </div>
    </div>
  );
}
