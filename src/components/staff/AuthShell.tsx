import Link from "next/link";
import type { ReactNode } from "react";
import { brand } from "@/lib/brand";

export default function AuthShell({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className="specimen-grid grid min-h-screen place-items-center bg-wall px-5 py-10 text-shopink">
      <div className="w-full max-w-sm">
        <Link href="/" className="inline-flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-[14px] bg-lime shadow-[inset_0_-1px_0_rgba(20,20,16,0.12)]">
            <span className="h-2.5 w-2.5 rounded-full bg-shopink" />
          </span>
          <span className="font-display text-[18px] font-medium tracking-[-0.03em]">
            {brand.name}
          </span>
          <span className="rounded-full border border-shopink/12 bg-sheet px-2.5 py-0.5 text-[10.5px] font-medium text-muted">
            staff
          </span>
        </Link>

        <h1 className="mt-8 font-display text-[40px] leading-[0.95] font-medium tracking-[-0.05em]">
          {title}
        </h1>
        <p className="mt-2 max-w-[40ch] text-[13.5px] leading-relaxed text-muted">{description}</p>

        <div className="mt-6 rounded-[28px] border border-shopink/14 bg-sheet p-5 shadow-[0_24px_54px_-32px_rgba(20,20,16,0.2)] sm:p-6">
          {children}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-muted">
          <Link href="/staff/login" className="transition hover:text-shopink">
            ← Back to sign in
          </Link>
          {process.env.NODE_ENV !== "production" ? (
            <Link href="/staff/outbox" className="transition hover:text-shopink">
              Local email outbox
            </Link>
          ) : null}
        </div>
      </div>
    </main>
  );
}
