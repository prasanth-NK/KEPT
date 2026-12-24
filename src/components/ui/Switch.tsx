"use client";

type Props = {
  checked: boolean;
  onChange?: (next: boolean) => void;
  id?: string;
  label: string;
  description?: string;
  disabled?: boolean;
};

/**
 * Toggle switch that communicates state with both knob position and the explicit
 * "On" / "Off" word (never colour alone).
 */
export function Switch({ checked, onChange, id, label, description, disabled = false }: Props) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="text-[14px] font-semibold text-[var(--kept-ink)]">{label}</div>
        {description ? (
          <p className="mt-0.5 text-[13px] leading-[18px] text-[var(--kept-ink-muted)]">
            {description}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-2.5">
        <button
          id={id}
          type="button"
          role="switch"
          aria-checked={checked}
          disabled={disabled}
          onClick={() => onChange?.(!checked)}
          className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
            checked
              ? "border-[var(--kept-green-hover)] bg-[var(--kept-green)]"
              : "border-[var(--kept-border-input)] bg-[var(--kept-surface-sunken)]"
          }`}
        >
          <span className="sr-only">{label}</span>
          <span
            aria-hidden="true"
            className={`inline-block h-5 w-5 rounded-full bg-[var(--kept-bg)] shadow-xs transition-transform ${
              checked ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
        <span className="min-w-[26px] text-[13px] font-semibold text-[var(--kept-ink)]">
          {checked ? "On" : "Off"}
        </span>
      </div>
    </div>
  );
}
