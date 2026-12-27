"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { joinAction } from "@/app/join/actions";
import { Alert } from "@/components/ui/Alert";
import type { CardKind } from "@/lib/cards/kind";
import type { JoinState } from "@/lib/forms";
import { MARKETING_CONSENT } from "@/lib/marketing-consent-shared";

const KIND_WORD: Record<CardKind, string> = {
  stamps: "card",
  spin: "spin card",
  points: "points card",
  levels: "level card",
  prepaid: "prepaid card",
  membership: "membership card",
  pack: "visit pack",
  coupon: "coupon",
};

const initial: JoinState = { error: "" };

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export default function JoinForm({
  slug,
  shopName,
  refCode,
  source = "direct",
  kind = "stamps",
}: {
  slug: string;
  shopName: string;
  refCode?: string;
  source?: string;
  kind?: CardKind;
}) {
  const word = KIND_WORD[kind];
  const [startedAt] = useState(() => Date.now());
  const [state, action, pending] = useActionState(joinAction, initial);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="startedAt" value={startedAt} />
      <div aria-hidden="true" className="absolute left-[-9999px] top-auto h-px w-px overflow-hidden">
        <label>
          Company website
          <input name="companyWebsite" type="text" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <input type="hidden" name="src" value={source} />
      {refCode ? <input type="hidden" name="ref" value={refCode} /> : null}

      <div>
        <label htmlFor="join-first-name" className="kept-field-label">
          Your first name
        </label>
        <input
          id="join-first-name"
          name="name"
          required
          maxLength={30}
          autoComplete="given-name"
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? "join-error" : undefined}
          placeholder="Hannah"
          className={`kept-input ${state.error ? "kept-input-error" : ""}`}
        />
      </div>

      {kind !== "stamps" ? null : (
        <div>
          <div className="mb-1.5 flex items-baseline justify-between gap-2">
            <span className="text-[14px] font-semibold text-[var(--kept-ink)]">
              Birthday <span className="font-normal text-[var(--kept-ink-muted)]">(optional)</span>
            </span>
            <span className="text-[13px] text-[var(--kept-ink-muted)]">A gift stamp on the day</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <select
              name="birthMonth"
              defaultValue=""
              aria-label="Birthday month"
              className="kept-input"
            >
              <option value="">Month</option>
              {MONTHS.map((month, index) => (
                <option key={month} value={index + 1}>
                  {month}
                </option>
              ))}
            </select>
            <select
              name="birthDay"
              defaultValue=""
              aria-label="Birthday day"
              className="kept-input"
            >
              <option value="">Day</option>
              {Array.from({ length: 31 }, (_, index) => (
                <option key={index + 1} value={index + 1}>
                  {index + 1}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      <div className="mt-4 rounded-[14px] border border-shopink/12 bg-wall/50 px-3.5 py-3">
        <label className="flex cursor-pointer items-start gap-2.5 text-[12.5px] leading-relaxed text-shopink">
          <input
            type="checkbox"
            name="marketingOptIn"
            value="1"
            defaultChecked={false}
            className="mt-1 h-4 w-4 shrink-0 rounded border-shopink/30 accent-shopink"
          />
          <span>
            {MARKETING_CONSENT.label(shopName)}{" "}
            <Link
              href="/privacy"
              className="whitespace-nowrap text-[12px] text-quiet underline decoration-shopink/30 underline-offset-2 hover:text-shopink"
            >
              Privacy policy
            </Link>
          </span>
        </label>
      </div>

      {state.error ? (
        <Alert variant="error">
          <span id="join-error">{state.error}</span>
        </Alert>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="kept-btn kept-btn-primary kept-btn-lg w-full"
      >
        {pending ? `Making your ${word}…` : `Get my ${word}`}
      </button>

      <p className="m-0 text-center text-[13px] text-[var(--kept-ink-muted)]">
        No app. No account.
      </p>
    </form>
  );
}
