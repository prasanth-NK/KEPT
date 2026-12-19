import type { Metadata } from "next";
import Link from "next/link";
import CounterNav from "@/components/counter/CounterNav";
import ResendVerification from "@/components/staff/ResendVerification";
import { requireStaff } from "@/lib/auth";
import { allowanceFor } from "@/lib/billing/allowance";
import { brand } from "@/lib/brand";
import { ensureSeed } from "@/lib/seed";
import { needsVerification } from "@/lib/staff-tokens";
import { signOutAction } from "./actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Counter · Kept.",
  robots: { index: false, follow: false },
};

export default async function CounterLayout({ children }: { children: React.ReactNode }) {
  await ensureSeed();
  const { staff, shop } = await requireStaff();
  const allowance = await allowanceFor(shop.id);
  const unverified = await needsVerification(staff);
  const planLine =
    allowance.plan === "unlimited"
      ? allowance.comped
        ? "Unlimited plan · demo shop"
        : "Unlimited plan"
      : `Free plan · ${allowance.used} of ${allowance.limit} visits`;
  const limit = allowance.limit ?? 100;
  const usedPct = Math.min(100, Math.round((allowance.used / Math.max(1, limit)) * 100));

  return (
    <div className="mx-auto max-w-[1200px] px-5 pb-16">
      <header className="no-print pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/counter" className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-lime">
              <span className="h-3 w-3 rounded-full bg-shopink" />
            </span>
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-2">
                <span className="truncate font-display text-[19px] leading-tight font-semibold tracking-[-0.04em]">
                  {shop.name}
                </span>
                <span className="rounded-full border border-shopink/12 bg-surface px-2.5 py-0.5 text-[10.5px] font-medium text-muted">
                  {planLine}
                </span>
              </span>
              <span className="mt-0.5 block text-[11px] text-muted">
                {staff.name} · {staff.role} · {brand.name}
              </span>
            </span>
          </Link>

          <form action={signOutAction}>
            <button
              type="submit"
              className="min-h-9! rounded-full border border-transparent px-3 py-1.5 text-[12px] text-muted transition hover:border-shopink/12 hover:bg-surface hover:text-shopink"
            >
              Sign out
            </button>
          </form>
        </div>

        <div className="mt-3.5">
          <CounterNav />
        </div>

        {unverified ? (
          <div className="no-print mt-4 rounded-[20px] border border-warning/30 bg-warning-bg px-4 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-warning">
              Email not verified
            </p>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-shopink">
              Confirm {staff.email} to recover this login and invite staff. The link expires in 24
              hours.
            </p>
            <div className="mt-2.5">
              <ResendVerification />
            </div>
          </div>
        ) : null}

        {allowance.plan !== "unlimited" ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[20px] bg-surface px-4 py-3">
            <div className="min-w-[220px] flex-1">
              <p className="text-[12px] font-medium text-shopink">
                Starter: {allowance.used} of {limit} free visits used
              </p>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-line">
                <div className="h-full rounded-full bg-lime" style={{ width: `${usedPct}%` }} />
              </div>
            </div>
            <Link
              href="/counter/plan"
              className="inline-flex min-h-10 items-center rounded-full bg-lime px-4 text-[12px] font-medium text-shopink transition hover:bg-accent-hover"
            >
              Get Unlimited →
            </Link>
          </div>
        ) : null}
      </header>

      {allowance.paused ? (
        <div className="no-print mt-4 rounded-[20px] border border-warning/30 bg-warning-bg p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-warning">Counter paused</p>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-shopink">
            {allowance.reason === "allowance_used"
              ? `Your first ${limit} visits are used. Subscribe to keep stamping.`
              : "Your plan is not active. Subscribe to keep stamping."}{" "}
            Customers keep their cards and everything they collected.
          </p>
          <Link
            href="/counter/plan"
            className="mt-2.5 inline-flex rounded-full bg-lime px-3.5 py-2 text-[11.5px] font-medium text-shopink transition hover:bg-accent-hover"
          >
            See plans and prices
          </Link>
        </div>
      ) : null}

      <main className="mt-5">{children}</main>
    </div>
  );
}
