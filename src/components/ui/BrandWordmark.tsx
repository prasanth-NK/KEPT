import Link from "next/link";
import { brand } from "@/lib/brand";

type MarkProps = {
  size?: "sm" | "md";
  className?: string;
};

/**
 * Isolated brand square mark and wordmark so renaming/rebranding updates every
 * screen from one component + src/lib/brand.ts.
 */
export function BrandMark({ size = "md", className = "" }: MarkProps) {
  return (
    <span
      className={`kept-mark ${size === "sm" ? "kept-mark-sm" : ""} ${className}`.trim()}
      aria-hidden="true"
    />
  );
}

type WordmarkProps = {
  href?: string;
  size?: "sm" | "md";
  className?: string;
};

export function BrandWordmark({ href, size = "md", className = "" }: WordmarkProps) {
  const inner = (
    <>
      <BrandMark size={size} />
      <span>{brand.name}</span>
    </>
  );
  const cls = `kept-brand ${size === "sm" ? "text-[18px]" : ""} ${className}`.trim();
  if (href) {
    return (
      <Link href={href} className={cls}>
        {inner}
      </Link>
    );
  }
  return <span className={cls}>{inner}</span>;
}
