"use client";

import Link from "next/link";
import { useState } from "react";
import { FREE_VISITS, PRICE_TEXT } from "@/lib/billing/plans";
import { moneyWhole } from "@/lib/money";

type Props = {
  prepaid: boolean;
  cardKindsLabel: string;
};

/**
 * Interactive Monthly/Yearly billing switcher for /pricing. Both Monthly and
 * Yearly UK prices + VAT summary stay in the rendered markup so screen readers
 * and billing verification see full pricing transparency without needing state.
 */
export default function PricingPlansToggle({ prepaid, cardKindsLabel }: Props) {
  const [period, setPeriod] = useState<"month" | "year">("month");
  const isYear = period === "year";

  return (
    <>
      <div className="mt-6 flex justify-center">
        <div
          role="group"
          aria-label="Billing interval"
          className="inline-flex max-w-full rounded-full border border-[var(--kept-border)] bg-[var(--kept-surface)] p-1"
        >
          <button
            type="button"
            onClick={() => setPeriod("month")}
            aria-pressed={!isYear}
            className={`min-h-[44px] cursor-pointer rounded-full px-4 py-1.5 text-center text-[13px] leading-tight transition-colors sm:px-5 sm:text-[14px] ${
              !isYear
                ? "bg-[var(--kept-ink)] font-bold text-white"
                : "font-semibold text-[var(--kept-ink)] hover:bg-[var(--kept-surface-sunken)]"
            }`}
          >
            <span className="sm:hidden">Monthly<br />{PRICE_TEXT.monthAmount} + VAT</span>
            <span className="hidden sm:inline">Monthly · {PRICE_TEXT.monthAmount} + VAT</span>
          </button>
          <button
            type="button"
            onClick={() => setPeriod("year")}
            aria-pressed={isYear}
            className={`min-h-[44px] cursor-pointer rounded-full px-4 py-1.5 text-center text-[13px] leading-tight transition-colors sm:px-5 sm:text-[14px] ${
              isYear
                ? "bg-[var(--kept-ink)] font-bold text-white"
                : "font-semibold text-[var(--kept-ink)] hover:bg-[var(--kept-surface-sunken)]"
            }`}
          >
            <span className="sm:hidden">Yearly<br />{PRICE_TEXT.year}</span>
            <span className="hidden sm:inline">Yearly · {PRICE_TEXT.year}</span>
          </button>
        </div>
      </div>

      <div className="mx-auto mt-9 grid max-w-[980px] gap-6 md:grid-cols-2">
        {/* Free card */}
        <article className="flex flex-col justify-between rounded-[28px] bg-[var(--kept-green)] p-8 text-[var(--kept-ink)]">
          <div>
            <div className="text-[15px] font-bold">Free</div>
            <div className="mt-2 flex flex-wrap items-baseline gap-2.5">
              <span className="text-[54px] font-extrabold leading-none tracking-[-0.03em]">
                {moneyWhole(0)}
              </span>
              <span className="text-[16px] font-semibold">for your first {FREE_VISITS} visits</span>
            </div>
            <p className="mt-2 text-[15px] font-medium">
              {`The first ${FREE_VISITS} visits. No card needed. No time limit.`}
            </p>

            <ul className="mt-6 grid gap-3 sm:grid-cols-2">
              {[
                `${FREE_VISITS} counter visits`,
                cardKindsLabel,
                "Unlimited customers",
                "Apple & Google Wallet",
                "Printable A4 poster",
                "Messages, offers & reviews",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-[14.5px] font-medium">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--kept-ink)] text-[11px] font-extrabold text-white"
                  >
                    ✓
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <p className="mt-5 text-[13.5px] font-medium text-[#1b261c]">
              Includes Stamps, Spin to win, Points, Levels,{" "}
              {prepaid ? "Prepaid, " : ""}Membership, Visit pack and Coupon.{" "}
              <Link
                href="/cards"
                className="font-bold underline decoration-[var(--kept-ink)]/40 underline-offset-4 hover:decoration-[var(--kept-ink)]"
              >
                Explore card types
              </Link>
              .
            </p>
          </div>

          <div className="mt-7">
            <Link href="/signup" className="kept-btn kept-btn-dark kept-btn-lg w-full">
              Start free →
            </Link>
          </div>
        </article>

        {/* Unlimited card */}
        <article className="flex flex-col justify-between rounded-[28px] bg-[var(--kept-ink)] p-8 text-white">
          <div>
            <div className="text-[15px] font-bold">Unlimited</div>
            <div className="mt-2 flex flex-wrap items-baseline gap-2.5">
              <span className="text-[54px] font-extrabold leading-none tracking-[-0.03em]">
                {isYear ? PRICE_TEXT.yearAmount : PRICE_TEXT.monthAmount}
              </span>
              <span className="text-[15px] font-semibold text-[#b2b8b3]">
                {isYear ? "+ VAT a year" : "+ VAT a month"}
              </span>
            </div>
            <p className="mt-2 text-[14.5px] text-[#b2b8b3]">
              {isYear
                ? `${PRICE_TEXT.month} or ${PRICE_TEXT.year} · save 16%`
                : `Or ${PRICE_TEXT.year} · save 16%`}
            </p>

            <ul className="mt-6 grid gap-3">
              {[
                "Everything in Free, with no visit limit",
                "Your counter never pauses",
                "Keep every customer card you collect",
                "Cancel any time from Plan & billing",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-[15px]">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--kept-green)] text-[11px] font-extrabold text-[var(--kept-ink)]"
                  >
                    ✓
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-7 space-y-2.5">
            <Link href="/counter/plan" className="kept-btn kept-btn-primary kept-btn-lg w-full">
              Go Unlimited →
            </Link>
            <p className="m-0 text-center text-[13px] text-[#b2b8b3]">
              New here?{" "}
              <Link href="/signup" className="font-semibold text-white underline underline-offset-4">
                Start free
              </Link>
              , then upgrade from Plan &amp; billing.
            </p>
          </div>
        </article>
      </div>
    </>
  );
}
