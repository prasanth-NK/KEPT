"use client";

import { useActionState } from "react";
import { sendSmartPromptAction } from "@/app/counter/actions";
import type { SmartPrompt } from "@/lib/dashboard";
import { emptyFormState } from "@/lib/forms";

function PromptRow({ prompt }: { prompt: SmartPrompt }) {
  const [state, action, pending] = useActionState(sendSmartPromptAction, emptyFormState);

  return (
    <form
      action={action}
      className="flex flex-col justify-between gap-4 rounded-[20px] border border-[#cfe9bf] bg-[var(--kept-green-soft)] px-5 py-4 sm:flex-row sm:items-center"
    >
      <input type="hidden" name="audience" value={prompt.audience} />
      <input type="hidden" name="text" value={prompt.messageText} />
      <div className="flex min-w-0 items-start gap-3.5">
        <span
          aria-hidden="true"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--kept-green)] text-[var(--kept-ink)]"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
        </span>
        <div className="min-w-0">
          <div className="text-[13px] font-bold text-[#1F5A12]">{prompt.eyebrow}</div>
          <h3 className="m-0 mt-0.5 text-[17px] font-bold leading-[24px] text-[var(--kept-ink)]">
            {prompt.title}
          </h3>
          <p className="m-0 mt-0.5 text-[14px] leading-[20px] text-[var(--kept-ink-muted)]">
            {prompt.detail}
          </p>
          {state.ok ? (
            <p className="m-0 mt-1.5 font-mono text-[12px] font-semibold text-[#1F5A12]">
              {state.ok}
            </p>
          ) : null}
          {state.error ? (
            <p role="alert" className="m-0 mt-1.5 text-[13px] font-semibold text-[#991b1b]">
              {state.error}
            </p>
          ) : null}
        </div>
      </div>

      <button
        type="submit"
        disabled={pending || Boolean(state.ok)}
        className="min-h-[44px] shrink-0 cursor-pointer rounded-full bg-[var(--kept-ink)] px-5 text-[15px] font-bold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-55"
      >
        {pending
          ? "Sending…"
          : state.ok
            ? "Queued ✓"
            : `Send nudge (${prompt.recipients})`}
      </button>
    </form>
  );
}

export default function SmartPromptBanner({ prompts }: { prompts: SmartPrompt[] }) {
  if (prompts.length === 0) return null;

  return (
    <section aria-label="Suggested next steps" className="space-y-3">
      {prompts.map((prompt) => (
        <PromptRow key={prompt.id} prompt={prompt} />
      ))}
    </section>
  );
}
