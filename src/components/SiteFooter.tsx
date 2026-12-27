import Link from "next/link";
import { BrandWordmark } from "@/components/ui/BrandWordmark";
import { brand, companyLines, supportEmail } from "@/lib/brand";

const footerLinks = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/cards", label: "Card types" },
  { href: "/features", label: "Features" },
  { href: "/pricing", label: "Pricing" },
  { href: "/design", label: "Free card design" },
  { href: "/staff/login", label: "Sign in" },
  { href: "/support", label: "Support" },
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
  { href: "/refunds", label: "Refunds" },
] as const;

export default function SiteFooter() {
  const email = supportEmail();
  const company = companyLines();

  return (
    <footer className="no-print mt-16 border-t border-[var(--kept-border)] bg-[var(--kept-bg)]">
      <div className="mx-auto flex max-w-[var(--kept-max-width)] flex-col gap-6 px-5 py-10 sm:px-8 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2">
          <BrandWordmark href="/" size="sm" />
          <p className="m-0 text-[13px] text-[var(--kept-ink-muted)]">{brand.ukSubtitle}</p>
          {company.length > 0 ? (
            <p className="m-0 text-[13px] leading-relaxed text-[var(--kept-ink-muted)]">
              {company.join(" · ")}
            </p>
          ) : null}
          {email ? (
            <p className="m-0 text-[13px] text-[var(--kept-ink-muted)]">
              <a
                href={`mailto:${email}`}
                className="underline decoration-[var(--kept-border-strong)] underline-offset-4 hover:text-[var(--kept-ink)]"
              >
                {email}
              </a>
            </p>
          ) : null}
        </div>

        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-6 gap-y-2.5">
          {footerLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-[14px] font-medium text-[var(--kept-ink-muted)] transition-colors hover:text-[var(--kept-ink)]"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
