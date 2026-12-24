"use client";

import { useActionState, useState } from "react";
import { runAutomationsAction, sendMessageAction } from "@/app/counter/actions";
import { AUDIENCES } from "@/lib/messages/audience-labels";
import { emptyFormState } from "@/lib/forms";

const TEMPLATES = [
  { label: "New launch", text: "Something new is in. Come try it this week." },
  { label: "20% off", text: "This week only: 20% off. Show your card at the counter." },
  { label: "We miss you", text: "We miss you. Come back this week and pick up where you left off." },
];

export default function MessagesForm({
  timezone,
  shopName = "Your shop pass",
  shopMark = "K",
  brandBg = "#3B2A20",
  brandFg = "#E8D3AE",
  totalCards,
  heading = "Send a promotion",
  buttonLabel = "Send promotion",
  showAutomation = true,
  templates = false,
}: {
  timezone: string;
  shopName?: string;
  shopMark?: string;
  brandBg?: string;
  brandFg?: string;
  totalCards?: number;
  heading?: string;
  buttonLabel?: string;
  showAutomation?: boolean;
  templates?: boolean;
}) {
  const [send, sendAction, sending] = useActionState(sendMessageAction, emptyFormState);
  const [run, runAction, running] = useActionState(runAutomationsAction, emptyFormState);
  const [text, setText] = useState("");
  const previewText = text.trim() || "New winter blend is in. Drop by this week.";

  return (
    <div className="space-y-4">
      <form
        action={sendAction}
        className="rounded-[22px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-5 shadow-[var(--kept-shadow-sm)] sm:p-6"
      >
        <h2 className="m-0 text-[20px] font-extrabold tracking-[-0.02em] text-[var(--kept-ink)]">
          {heading}
        </h2>

        <label className="mt-4 block">
          <span className="kept-field-label">Message</span>
          <textarea
            name="text"
            required
            maxLength={140}
            rows={3}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Write your message"
            className="kept-input min-h-[84px] resize-none py-2.5 leading-[22px]"
          />
          <span className="mt-1 block text-right text-[13px] tabular-nums text-[var(--kept-ink-muted)]">
            {text.length}/140
          </span>
        </label>

        {templates ? (
          <div className="mt-1 flex flex-wrap gap-2">
            {TEMPLATES.map((template) => (
              <button
                key={template.label}
                type="button"
                onClick={() => setText(template.text)}
                className="min-h-[40px] cursor-pointer rounded-full border border-[var(--kept-border)] bg-[var(--kept-surface)] px-3.5 text-[13px] font-semibold text-[var(--kept-ink-muted)] transition hover:border-[var(--kept-ink)] hover:text-[var(--kept-ink)]"
              >
                {template.label}
              </button>
            ))}
          </div>
        ) : null}

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="kept-field-label">Who gets it</span>
            <select name="audience" defaultValue="everyone" className="kept-input">
              {AUDIENCES.map((audience) => (
                <option key={audience.value} value={audience.value}>
                  {audience.label} · {audience.hint}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="kept-field-label">When</span>
            <select name="timing" defaultValue="now" className="kept-input">
              <option value="now">Send now</option>
              <option value="hour">In one hour</option>
              <option value="tomorrow">Tomorrow at 10:00</option>
            </select>
          </label>
        </div>

        <div className="mt-4 rounded-[14px] border border-[var(--kept-border)] bg-[var(--kept-surface)] px-4 py-3.5">
          <div className="text-[15px] font-extrabold text-[var(--kept-ink)]">
            {typeof totalCards === "number"
              ? totalCards === 0
                ? "0 cards joined yet"
                : `Reaches ${totalCards} saved ${totalCards === 1 ? "card" : "cards"}`
              : "Delivery window"}
          </div>
          <p className="m-0 mt-0.5 text-[14px] leading-[20px] text-[var(--kept-ink-muted)]">
            Shop time: {timezone}. A send inside quiet hours waits for the daytime window to open.
          </p>
        </div>

        <div className="mt-4 rounded-[16px] bg-[var(--kept-ink)] p-4 text-white">
          <div className="flex items-center justify-between text-[13px] text-[var(--kept-muted-on-dark)]">
            <span>Lock screen preview</span>
            <span>Wallet update</span>
          </div>
          <div className="mt-2.5 rounded-[12px] bg-white px-3.5 py-3 text-[var(--kept-ink)]">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[7px] text-[9px] font-extrabold"
                  style={{ backgroundColor: brandBg, color: brandFg }}
                >
                  {shopMark}
                </span>
                <span className="text-[14px] font-bold">{shopName}</span>
              </span>
              <span className="text-[13px] text-[var(--kept-ink-muted)]">now</span>
            </div>
            <p className="m-0 mt-1 text-[15px] leading-[21px] text-[var(--kept-ink)]">
              {previewText}
            </p>
          </div>
        </div>

        {send.error ? (
          <p role="alert" className="m-0 mt-3 text-[14px] font-semibold text-[#991b1b]">
            {send.error}
          </p>
        ) : null}
        {send.ok ? (
          <p className="m-0 mt-3 text-[14px] font-semibold text-[#1F5A12]">{send.ok}</p>
        ) : null}

        <button
          type="submit"
          disabled={sending}
          className="kept-btn kept-btn-primary kept-btn-lg mt-4 w-full"
        >
          {sending ? "Sending…" : buttonLabel}
        </button>
      </form>

      {showAutomation ? (
        <form
          action={runAction}
          className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[var(--kept-border)] bg-[var(--kept-bg)] px-5 py-4 shadow-[var(--kept-shadow-sm)]"
        >
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-bold text-[var(--kept-ink)]">
              Birthday, win-back and queued sends check once a minute.
            </div>
            <div className="text-[14px] text-[var(--kept-ink-muted)]">
              Run the check now to see the result at once.
            </div>
          </div>
          <button type="submit" disabled={running} className="kept-btn kept-btn-secondary kept-btn-sm shrink-0">
            {running ? "Checking…" : "Check now"}
          </button>
          {run.ok ? <p className="m-0 w-full text-[13px] font-semibold text-[#1F5A12]">{run.ok}</p> : null}
          {run.error ? (
            <p role="alert" className="m-0 w-full text-[13px] font-semibold text-[#991b1b]">
              {run.error}
            </p>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
