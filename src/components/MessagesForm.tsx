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
  heading = "New message",
  buttonLabel = "Send message",
  showAutomation = true,
  templates = false,
}: {
  timezone: string;
  heading?: string;
  buttonLabel?: string;
  showAutomation?: boolean;
  templates?: boolean;
}) {
  const [send, sendAction, sending] = useActionState(sendMessageAction, emptyFormState);
  const [run, runAction, running] = useActionState(runAutomationsAction, emptyFormState);
  const [text, setText] = useState("");

  return (
    <div className="mt-5 space-y-3">
      <form action={sendAction} className="rounded-[24px] border border-shopink/12 bg-surface p-6 shadow-[0_14px_34px_-26px_rgba(20,20,16,0.18)]">
        <div className="text-[10.5px] uppercase tracking-[0.2em] text-muted">{heading}</div>

        <label className="mt-3 block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Text</span>
          <textarea
            name="text"
            required
            maxLength={140}
            rows={3}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="New winter blend is in. Drop by this week."
            className="mt-1.5 w-full resize-none rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] leading-relaxed text-paper outline-none focus:border-lime/60"
          />
          <span className="mt-1 block text-right text-[10.5px] text-muted">{text.length}/140</span>
        </label>

        {templates ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {TEMPLATES.map((template) => (
              <button
                key={template.label}
                type="button"
                onClick={() => setText(template.text)}
                className="min-h-11 rounded-full border border-line px-3 py-1 text-[11px] text-muted transition hover:border-lime hover:text-shopink"
              >
                {template.label}
              </button>
            ))}
          </div>
        ) : null}

        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Who gets it</span>
            <select
              name="audience"
              defaultValue="everyone"
              className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3 py-2.5 text-[13.5px] text-paper outline-none focus:border-lime/60"
            >
              {AUDIENCES.map((audience) => (
                <option key={audience.value} value={audience.value}>
                  {audience.label} · {audience.hint}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-[11px] uppercase tracking-[0.16em] text-muted">When</span>
            <select
              name="timing"
              defaultValue="now"
              className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3 py-2.5 text-[13.5px] text-paper outline-none focus:border-lime/60"
            >
              <option value="now">Send now</option>
              <option value="hour">In one hour</option>
              <option value="tomorrow">Tomorrow at 10:00</option>
            </select>
          </label>
        </div>

        <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
          Shop time: {timezone}. A send inside quiet hours waits for the window to open.
        </p>

        <div className="mt-4 rounded-[20px] border border-shopink/12 bg-shopink p-3.5 text-wall">
          <div className="flex items-center justify-between font-mono text-[9.5px] uppercase tracking-[0.16em] text-wall/65">
            <span>Lock screen preview</span>
            <span className="text-lime">Wallet alert</span>
          </div>
          <div className="mt-2.5 rounded-[14px] bg-sheet px-3.5 py-2.5 text-shopink shadow-[0_12px_24px_-14px_rgba(0,0,0,0.5)]">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <span className="grid h-4 w-4 place-items-center rounded-[5px] bg-lime">
                  <span className="h-1.5 w-1.5 rounded-full bg-shopink" />
                </span>
                <span className="text-[11px] font-semibold">Your shop pass</span>
              </span>
              <span className="font-mono text-[9px] text-muted">now</span>
            </div>
            <p className="mt-1 text-[12px] leading-snug text-quiet">
              {text.trim() || "New winter blend is in. Drop by this week."}
            </p>
          </div>
        </div>

        {send.error ? <p role="alert" className="mt-3 text-[12.5px] text-danger">{send.error}</p> : null}
        {send.ok ? <p className="mt-3 text-[12.5px] text-success">{send.ok}</p> : null}

        <button
          type="submit"
          disabled={sending}
          className="mt-4 rounded-full bg-lime px-4 py-3 text-[14px] font-medium text-shopink transition hover:brightness-105 disabled:opacity-50"
        >
          {sending ? "Sending…" : buttonLabel}
        </button>
      </form>

      {showAutomation ? (
        <form action={runAction} className="flex flex-wrap items-center gap-3 rounded-[24px] border border-shopink/12 bg-surface px-5 py-4 shadow-[0_14px_34px_-26px_rgba(20,20,16,0.18)]">
          <div className="min-w-0 flex-1">
            <div className="text-[14px] text-shopink">Birthday, win-back and queued sends check once a minute.</div>
            <div className="text-[12.5px] text-muted">Run the check now to see the result at once.</div>
          </div>
          <button
            type="submit"
            disabled={running}
            className="shrink-0 rounded-lg border border-line px-3 py-2 text-[12.5px] text-muted transition hover:text-paper disabled:opacity-50"
          >
            {running ? "Checking…" : "Check now"}
          </button>
          {run.ok ? <p className="w-full text-[12.5px] text-success">{run.ok}</p> : null}
          {run.error ? <p className="w-full text-[12.5px] text-danger">{run.error}</p> : null}
        </form>
      ) : null}
    </div>
  );
}
