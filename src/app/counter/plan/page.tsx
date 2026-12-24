import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { allowanceFor } from "@/lib/billing/allowance";
import { PLANS, PRICE_TEXT } from "@/lib/billing/plans";
import { billingProvider } from "@/lib/billing/provider";
import { ensureSeed } from "@/lib/seed";
import { cancelPlanAction, openPortalAction, startCheckoutAction } from "./actions";
import CounterPageHeader from "@/components/counter/CounterPageHeader";

export const dynamic = "force-dynamic";

function dateLabel(ms: number): string {
  return new Date(ms).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default async function PlanPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; checkout?: string }>;
}) {
  await ensureSeed();
  const { staff, shop } = await requireStaff();
  const allowance = await allowanceFor(shop.id);
  const query = await searchParams;
  const owner = staff.role === "owner";
  const dev = billingProvider().id === "dev";
  const free = allowance.plan === "free";
  const end = allowance.renewsMs ? dateLabel(allowance.renewsMs) : "";
  const deadline = allowance.graceMs ?? allowance.renewsMs;
  const by = deadline ? dateLabel(deadline) : "";
  const pct = allowance.limit
    ? Math.min(100, Math.round((allowance.used / allowance.limit) * 100))
    : 100;

  const errorText =
    query.error === "owner"
      ? "Only the owner can change the plan."
      : query.error === "payment"
        ? "Payments are not connected yet. Add the payment keys, then try again."
        : query.error
          ? "Something went wrong. Try again."
          : "";

  return (
    <>
      <CounterPageHeader
        eyebrow="Plan"
        title="Plan & billing"
        description={`The first ${allowance.limit ?? 100} visits are free. Unlimited keeps the counter running after that.`}
      />

      {errorText ? (
        <p className="mt-4 rounded-xl border border-warning/30 bg-warning-bg px-4 py-3 text-[13.5px] text-warning">
          {errorText}
        </p>
      ) : null}

      {query.checkout === "done" ? (
        <p className="mt-4 rounded-xl border border-lime/25 bg-lime/[0.06] px-4 py-3 text-[13.5px] text-paper/85">
          Payment received. This page updates when the payment service confirms it.
        </p>
      ) : null}

      <section className="mt-5 rounded-2xl border border-line bg-surface p-5">
        {free ? (
          <>
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-[10px] uppercase tracking-[0.18em] text-muted">Free plan</span>
              <span className="text-[14px] text-muted">{`${allowance.left} left`}</span>
            </div>
            <p className="mt-2 font-display text-[22px] font-medium tracking-[-0.04em]">
              {`${allowance.used} of ${allowance.limit} visits used`}
            </p>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line/70">
              <div className="h-full rounded-full bg-lime" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-3 text-[14px] leading-relaxed text-paper/85">
              {allowance.paused
                ? "Your free visits are used. Subscribe to keep stamping."
                : allowance.used === 0
                  ? `Your first ${allowance.limit} visits are free. No card needed.`
                  : `${allowance.left} free visits left. Then subscribe to keep stamping.`}
            </p>
            {allowance.paused ? (
              <p className="mt-1.5 text-[14px] leading-relaxed text-muted">
                Your customers keep their cards and everything they collected.
              </p>
            ) : null}
          </>
        ) : (
          <>
            <span className="text-[10px] uppercase tracking-[0.18em] text-muted">
              {allowance.comped ? "Unlimited · demo shop" : "Unlimited plan"}
            </span>
            <p className="mt-2 font-display text-[22px] font-medium tracking-[-0.04em]">
              {allowance.comped
                ? "Every feature, no bill."
                : allowance.paused
                  ? "This plan is not active."
                  : allowance.cancelAtPeriodEnd
                    ? `Your plan runs to ${end}.`
                    : `Unlimited · renews ${end}`}
            </p>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
              {allowance.comped ? (
                "A demo shop has every feature and does not pay."
              ) : allowance.paused ? (
                "Your plan is not active. The counter is paused."
              ) : allowance.cancelAtPeriodEnd ? (
                "It will not renew."
              ) : allowance.status === "past_due" ? (
                `We could not take the last payment. Update your card by ${by}, or stamping pauses.`
              ) : (
                "No visit limit. Cancel any time."
              )}
            </p>

            {owner && !allowance.comped ? (
              <form action={dev ? cancelPlanAction : openPortalAction} className="mt-4">
                <button
                  type="submit"
                  className="rounded-lg border border-line px-3 py-2 text-[13.5px] text-muted transition hover:text-paper"
                >
                  {dev ? "Cancel plan" : "Manage billing"}
                </button>
              </form>
            ) : null}
          </>
        )}
      </section>

      {free ? (
        <>
          <div className="mt-8 flex items-baseline justify-between">
            <h2 className="font-display text-[20px] font-medium tracking-[-0.03em]">Go Unlimited</h2>
            <span className="text-[10.5px] uppercase tracking-[0.16em] text-muted">
              Every feature
            </span>
          </div>

          {dev ? (
            <p className="mt-1.5 text-[11px] text-muted">
              Test mode: the local checkout turns on Unlimited with no payment.
            </p>
          ) : null}

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {(["month", "year"] as const).map((period) => (
              <form
                key={period}
                action={startCheckoutAction}
                className="rounded-2xl border border-line bg-surface p-5"
              >
                <input type="hidden" name="period" value={period} />
                <p className="text-[10px] uppercase tracking-[0.18em] text-muted">
                  {PLANS[period].short}
                </p>
                <p className="mt-2 font-display text-[22px] leading-tight font-medium tracking-[-0.03em]">{PRICE_TEXT[period]}</p>
                <p className="mt-1 text-[14px] text-muted">
                  {period === "month" ? "Cancel any time." : "One payment for the year."}
                </p>
                <button
                  type="submit"
                  disabled={!owner}
                  className="mt-4 w-full rounded-lg bg-lime px-3 py-2 text-[13.5px] font-semibold text-shopink transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {period === "month" ? "Choose monthly" : "Choose yearly"}
                </button>
              </form>
            ))}
          </div>

          {!owner ? (
            <p className="mt-3 text-[14px] text-muted">Only the owner can change the plan.</p>
          ) : null}

          <p className="mt-4 text-[14px] leading-relaxed text-muted">
            Every plan includes every feature.{" "}
            <Link
              href="/pricing"
              className="text-paper/80 underline decoration-line underline-offset-4 transition hover:text-paper"
            >
              Compare the plans
            </Link>
          </p>
        </>
      ) : null}
    </>
  );
}
