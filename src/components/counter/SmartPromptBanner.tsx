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
      className="flex flex-col justify-between gap-3 rounded-[20px] border border-shopink/12 bg-bg/75 p-4 sm:flex-row sm:items-center"
    >
      <input type="hidden" name="audience" value={prompt.audience} />
      <input type="hidden" name="text" value={prompt.messageText} />
      <div className="min-w-0">
        <div className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-bottledeep">
          <span className="h-1.5 w-1.5 rounded-full bg-lime" aria-hidden="true" />
          <span>{prompt.eyebrow}</span>
        </div>
        <h3 className="mt-1 font-display text-[16px] font-medium leading-snug text-shopink">
          {prompt.title}
        </h3>
        <p className="mt-0.5 text-[12px] leading-relaxed text-quiet">{prompt.detail}</p>
        {state.ok ? (
          <p className="mt-1.5 font-mono text-[11px] font-medium text-bottledeep">{state.ok}</p>
        ) : null}
        {state.error ? (
          <p role="alert" className="mt-1.5 text-[11.5px] text-danger">{state.error}</p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={pending || Boolean(state.ok)}
        className="press shrink-0 rounded-full bg-shopink px-4 py-2.5 text-[12.5px] font-semibold text-wall transition hover:bg-shopink/90 disabled:cursor-not-allowed disabled:bg-mint disabled:text-muted"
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
    <section className="mt-4 rounded-[24px] bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="font-display text-[18px] font-medium tracking-[-0.03em] text-shopink">
            Smart suggestions
          </h2>
          <span className="rounded-full bg-lime/25 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-shopink">
            1-click CRM
          </span>
        </div>
        <span className="text-[11.5px] text-muted">
          Picked from today&apos;s card activity
        </span>
      </div>

      <div className="mt-3.5 grid gap-3 lg:grid-cols-2">
        {prompts.map((prompt) => (
          <PromptRow key={prompt.id} prompt={prompt} />
        ))}
      </div>
    </section>
  );
}
