import type { ReactNode } from "react";

export type AlertVariant = "error" | "success" | "warning";

type Props = {
  variant?: AlertVariant;
  className?: string;
  children: ReactNode;
};

/** Status banner that always pairs an accessible icon with message text. */
export function Alert({ variant = "error", className = "", children }: Props) {
  const cls = {
    error: "kept-alert-error",
    success: "kept-alert-success",
    warning: "kept-alert-warning",
  }[variant];

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={`kept-alert ${cls} ${className}`.trim()}
    >
      <svg
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        className="mt-0.5 h-4 w-4 shrink-0"
        aria-hidden="true"
      >
        {variant === "success" ? (
          <path d="M4.5 10.5l3.5 3.5L15.5 6.5" strokeLinecap="round" strokeLinejoin="round" />
        ) : variant === "warning" ? (
          <>
            <path d="M10 3.2L17 16H3L10 3.2z" strokeLinejoin="round" />
            <path d="M10 8.5v3.5M10 14h.01" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="10" cy="10" r="7.2" />
            <path d="M10 6.5v4.5M10 13.5h.01" strokeLinecap="round" />
          </>
        )}
      </svg>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
