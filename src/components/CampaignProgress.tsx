"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { CampaignProgress } from "@/lib/messages/campaigns";

/**
 * A send runs in the background. This keeps the counts live while the shop
 * owner watches, then asks the server page for the final list once.
 */
export default function CampaignProgress({ initial }: { initial: CampaignProgress }) {
  const [data, setData] = useState(initial);
  const router = useRouter();
  const wasActive = useRef(initial.status !== "sent");
  const active = data.status !== "sent";
  // A failed card is not done while it can still retry. At the end it is.
  const done = data.sent + data.skipped + (active ? 0 : data.failed);
  const pct = data.total > 0 ? Math.min(100, Math.round((done / data.total) * 100)) : 0;

  useEffect(() => {
    if (!active) return;
    let stopped = false;

    async function read() {
      try {
        const response = await fetch(
          `/api/counter/campaigns/${encodeURIComponent(initial.id)}`,
          { cache: "no-store" },
        );
        if (!response.ok) return;
        const next = (await response.json()) as CampaignProgress;
        if (!stopped) setData(next);
      } catch {
        // A lost poll is not a lost send. The next one catches up.
      }
    }

    void read();
    const timer = setInterval(() => void read(), 2500);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [active, initial.id]);

  useEffect(() => {
    if (wasActive.current && !active) router.refresh();
    wasActive.current = active;
  }, [active, router]);

  const label =
    data.status === "sent" ? "Send finished" : data.nextTryMs ? "Trying again soon" : "Sending now";
  const extra = data.skipped > 0 ? ` · ${data.skipped} skipped` : "";
  const failed =
    data.failed > 0
      ? data.status === "sent"
        ? ` · ${data.failed} failed`
        : ` · ${data.failed} failed, retrying`
      : "";

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[12px] font-medium text-shopink">{label}</span>
        <span className="text-[11px] tabular-nums text-muted">
          {done} of {data.total}
        </span>
      </div>

      <div className="mt-2 h-2 overflow-hidden rounded-full bg-shopink/10">
        <div
          className="h-full rounded-full bg-lime transition-[width] duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>

      <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
        {data.sent} of {data.total} cards updated{extra}
        {failed}.
      </p>

      {active ? (
        <p className="mt-1 text-[10.5px] leading-relaxed text-muted">
          Cards update one at a time in the background. The shop can keep working.
        </p>
      ) : null}
    </div>
  );
}
