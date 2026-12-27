import type { Metadata } from "next";
import Link from "next/link";
import CounterNav from "@/components/counter/CounterNav";
import ResendVerification from "@/components/staff/ResendVerification";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { BrandMark } from "@/components/ui/BrandWordmark";
import { requireStaff } from "@/lib/auth";
import { allowanceFor } from "@/lib/billing/allowance";
import { brand } from "@/lib/brand";
import { ensureSeed } from "@/lib/seed";
import { needsVerification } from "@/lib/staff-tokens";
import { signOutAction } from "./actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Counter · ${brand.name}`,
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
    <div className="min-h-screen bg-[var(--kept-surface)] text-[var(--kept-ink)]">
      {/* Sticky staff top bar matching 00-shared-pieces §5 */}
      <header className="no-print sticky top-0 z-[150] border-b border-[var(--kept-border)] bg-[var(--kept-bg)]">
        <div className="mx-auto flex max-w-[var(--kept-max-width)] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/counter" className="flex min-w-0 items-center gap-2.5">
              <BrandMark size="sm" />
              <span className="truncate text-[16px] font-extrabold tracking-tight text-[var(--kept-ink)]">
                {shop.name}
              </span>
            </Link>
            <Badge variant="neutral" className="hidden sm:inline-flex">
              {planLine}
            </Badge>
          </div>

          <div className="flex items-center gap-3">
            <CounterNav />

            <div className="hidden items-center gap-2 border-l border-[var(--kept-border)] pl-3 text-[13px] text-[var(--kept-ink-muted)] lg:flex">
              <span>{staff.name}</span>
              <form action={signOutAction}>
                <button
                  type="submit"
                  className="min-h-[36px] cursor-pointer rounded-full px-2.5 text-[13px] font-semibold text-[var(--kept-ink-muted)] transition-colors hover:bg-[var(--kept-surface)] hover:text-[var(--kept-ink)]"
                >
                  Sign out
                </button>
              </form>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[var(--kept-max-width)] px-4 pb-16 pt-4 sm:px-6">
        {/* Plan badge on phone + staff sign-out shortcut when tablet/desktop controls are collapsed */}
        <div className="no-print mb-3 flex items-center justify-between gap-2 text-[13px] lg:hidden">
          <Badge variant="neutral" className="sm:invisible">
            {planLine}
          </Badge>
          <form action={signOutAction}>
            <button
              type="submit"
              className="min-h-[36px] cursor-pointer rounded-full px-2.5 text-[13px] font-semibold text-[var(--kept-ink-muted)] hover:text-[var(--kept-ink)]"
            >
              Sign out
            </button>
          </form>
        </div>

        {unverified ? (
          <Alert variant="warning" className="no-print mb-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="font-bold">Email not verified</div>
                <div>
                  Confirm {staff.email} to recover this login and invite staff. The link expires in
                  24 hours.
                </div>
              </div>
              <ResendVerification />
            </div>
          </Alert>
        ) : null}

        {allowance.plan !== "unlimited" ? (
          <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[var(--kept-border)] bg-[var(--kept-bg)] px-4 py-3">
            <div className="min-w-[210px] flex-1">
              <div className="flex items-center justify-between gap-2 text-[13px] font-semibold text-[var(--kept-ink)]">
                <span>
                  Starter: {allowance.used} of {limit} free visits used
                </span>
                <span className="font-mono text-[12px] text-[var(--kept-ink-muted)]">{usedPct}%</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--kept-surface-sunken)]">
                <div
                  className="h-full rounded-full bg-[var(--kept-green)]"
                  style={{ width: `${usedPct}%` }}
                />
              </div>
            </div>
            <Link href="/counter/plan" className="kept-btn kept-btn-primary kept-btn-sm">
              Get Unlimited →
            </Link>
          </div>
        ) : null}

        {allowance.paused ? (
          <Alert variant="warning" className="no-print mb-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="font-bold">Counter paused</div>
                <div>
                  {allowance.reason === "allowance_used"
                    ? `Your first ${limit} visits are used. Subscribe to keep stamping.`
                    : "Your plan is not active. Subscribe to keep stamping."}{" "}
                  Customers keep their cards and everything they collected.
                </div>
              </div>
              <Link href="/counter/plan" className="kept-btn kept-btn-primary kept-btn-sm shrink-0">
                See plans and prices
              </Link>
            </div>
          </Alert>
        ) : null}

        <main>{children}</main>
      </div>
    </div>
  );
}
