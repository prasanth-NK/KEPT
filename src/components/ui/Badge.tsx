import type { ReactNode } from "react";

export type BadgeVariant = "neutral" | "warning" | "success" | "danger" | "dark" | "green";

type Props = {
  variant?: BadgeVariant;
  className?: string;
  children: ReactNode;
};

export function Badge({ variant = "neutral", className = "", children }: Props) {
  const variantCls = {
    neutral: "kept-badge-neutral",
    warning: "kept-badge-warning",
    success: "kept-badge-success",
    danger: "kept-badge-danger",
    dark: "kept-badge-dark",
    green: "kept-badge-green",
  }[variant];
  return <span className={`kept-badge ${variantCls} ${className}`.trim()}>{children}</span>;
}
