import type { ReactNode } from "react";

/** Crisp white page title card shared across counter sub-pages. */
export default function CounterPageHeader({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <header className="mt-1 rounded-[24px] border border-[var(--kept-border)] bg-[var(--kept-bg)] px-6 py-5 text-[var(--kept-ink)] shadow-[var(--kept-shadow-sm)] sm:px-7">
      <p className="m-0 flex items-center gap-2 text-[13px] font-semibold text-[var(--kept-ink-muted)]">
        <span
          aria-hidden="true"
          className="h-2 w-2 rounded-full bg-[var(--kept-green)]"
        />
        {eyebrow}
      </p>
      <div className="mt-1.5 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="m-0 text-[30px] font-extrabold leading-[1.08] tracking-[-0.03em] sm:text-[36px]">
            {title}
          </h1>
          {description ? (
            <p className="mt-1.5 m-0 max-w-[58ch] text-[15px] leading-[22px] text-[var(--kept-ink-muted)]">
              {description}
            </p>
          ) : null}
        </div>
        {children ? (
          <div className="flex flex-wrap items-center gap-2">{children}</div>
        ) : null}
      </div>
    </header>
  );
}
