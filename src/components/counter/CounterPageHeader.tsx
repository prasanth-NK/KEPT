import type { ReactNode } from "react";

/** The white title card that every counter screen uses. */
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
    <header className="mt-2 rounded-[24px] bg-surface px-6 py-5 text-shopink sm:px-7">
      <p className="flex items-center gap-2 text-[10.5px] font-medium uppercase tracking-[0.2em] text-muted">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-lime" />
        {eyebrow}
      </p>
      <div className="mt-1.5 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-[34px] leading-[1] font-medium tracking-[-0.05em] sm:text-[40px]">
            {title}
          </h1>
          {description ? (
            <p className="mt-2 max-w-[58ch] text-[14px] leading-relaxed text-muted">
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
