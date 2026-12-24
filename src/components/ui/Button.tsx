import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "dark" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg" | "counter";

function buttonClasses(variant: ButtonVariant, size: ButtonSize, extra = "") {
  const variantCls = {
    primary: "kept-btn-primary",
    dark: "kept-btn-dark",
    secondary: "kept-btn-secondary",
    ghost: "kept-btn-ghost",
    danger: "kept-btn-danger",
  }[variant];

  const sizeCls = {
    sm: "kept-btn-sm",
    md: "",
    lg: "kept-btn-lg",
    counter: "kept-btn-counter",
  }[size];

  return `kept-btn ${variantCls} ${sizeCls} ${extra}`.trim();
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
};

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button type={type} className={buttonClasses(variant, size, className)} {...rest}>
      {children}
    </button>
  );
}

type LinkButtonProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
};

export function LinkButton({
  href,
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...rest
}: LinkButtonProps) {
  return (
    <Link href={href} className={buttonClasses(variant, size, className)} {...rest}>
      {children}
    </Link>
  );
}
