"use client";

export default function PrintButton({ label = "Print poster" }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded-full bg-lime px-4 py-2.5 text-[12.5px] font-semibold text-shopink transition hover:brightness-105"
    >
      {label}
    </button>
  );
}
