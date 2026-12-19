"use client";

import type { CardKind } from "@/lib/cards/kind";
import { useEffect, useState } from "react";

type Row = {
  id: string;
  memberName: string;
  staffName: string | null;
  code: string;
  createdMs: number;
};

export default function StampList({
  rows,
  kind = "stamps",
}: {
  rows: Row[];
  kind?: CardKind;
}) {
  const [times, setTimes] = useState<Record<string, string>>({});

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const row of rows) {
      next[row.id] = new Date(row.createdMs).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
    }
    setTimes(next);
  }, [rows]);

  if (rows.length === 0) {
    return (
      <p className="mt-3 text-[12.5px] text-muted">
        {kind === "coupon"
          ? "No coupon use yet. The first one shows here."
          : kind === "points"
            ? "No points visit yet. The first one shows here."
            : kind === "prepaid"
              ? "No top-up or charge yet. The first one shows here."
              : "No visits yet. The first one shows here."}
      </p>
    );
  }

  return (
    <ul className="mt-2 divide-y divide-line/60">
      {rows.map((row) => (
        <li key={row.id} className="flex items-center justify-between gap-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-lime" />
            <div className="min-w-0">
              <div className="truncate text-[12.5px] font-medium text-shopink">
                {row.memberName}
              </div>
              <div className="mt-0.5 text-[11px] text-muted">
                {row.staffName ? `by ${row.staffName}` : "staff"} · code {row.code}
              </div>
            </div>
          </div>
          <span className="shrink-0 font-mono text-[10.5px] text-muted">
            {times[row.id] ?? "—"}
          </span>
        </li>
      ))}
    </ul>
  );
}
