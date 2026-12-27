"use client";

import Link from "next/link";
import { useState } from "react";
import { BrandWordmark } from "@/components/ui/BrandWordmark";

const links = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/cards", label: "Card types" },
  { href: "/pricing", label: "Pricing" },
] as const;

type Props = {
  active?: string;
};

export default function SiteHeader({ active }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <header className="no-print sticky top-0 z-[200] border-b border-[var(--kept-border)] bg-[var(--kept-bg)]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[var(--kept-max-width)] items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <BrandWordmark href="/" />

        <nav aria-label="Primary" className="hidden items-center gap-7 md:flex">
          {links.map((item) => {
            const isActive = active === item.label;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`text-[15px] transition-colors ${
                  isActive
                    ? "font-bold text-[var(--kept-ink)]"
                    : "font-medium text-[var(--kept-ink-muted)] hover:text-[var(--kept-ink)]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-3">
          <Link
            href="/staff/login"
            className="hidden min-h-[44px] items-center px-3 text-[15px] font-semibold text-[var(--kept-ink-muted)] transition-colors hover:text-[var(--kept-ink)] sm:inline-flex"
          >
            Sign in
          </Link>
          <Link href="/signup" className="kept-btn kept-btn-dark">
            Start free
          </Link>

          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="site-mobile-nav"
            aria-label={open ? "Close menu" : "Open menu"}
            className="grid h-11 w-11 place-items-center rounded-[var(--kept-radius-sm)] border border-[var(--kept-border-strong)] bg-[var(--kept-bg)] text-[var(--kept-ink)] md:hidden"
          >
            <svg
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="h-5 w-5"
              aria-hidden="true"
            >
              {open ? (
                <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
              ) : (
                <path d="M3.5 6.5h13M3.5 13.5h13" strokeLinecap="round" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {open ? (
        <div
          id="site-mobile-nav"
          className="border-t border-[var(--kept-border)] bg-[var(--kept-bg)] px-5 py-4 md:hidden"
        >
          <nav aria-label="Mobile" className="flex flex-col gap-1">
            {links.map((item) => {
              const isActive = active === item.label;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex min-h-[44px] items-center justify-between rounded-[var(--kept-radius-sm)] px-3.5 text-[15px] ${
                    isActive
                      ? "bg-[var(--kept-surface)] font-bold text-[var(--kept-ink)]"
                      : "font-medium text-[var(--kept-ink)] hover:bg-[var(--kept-surface)]"
                  }`}
                >
                  <span>{item.label}</span>
                  <span aria-hidden="true" className="text-[14px] text-[var(--kept-ink-muted)]">
                    →
                  </span>
                </Link>
              );
            })}
            <Link
              href="/features"
              onClick={() => setOpen(false)}
              className="flex min-h-[44px] items-center justify-between rounded-[var(--kept-radius-sm)] px-3.5 text-[15px] font-medium text-[var(--kept-ink)] hover:bg-[var(--kept-surface)]"
            >
              <span>All features</span>
              <span aria-hidden="true" className="text-[14px] text-[var(--kept-ink-muted)]">
                →
              </span>
            </Link>
            <div className="mt-2 border-t border-[var(--kept-border)] pt-2">
              <Link
                href="/staff/login"
                onClick={() => setOpen(false)}
                className="flex min-h-[44px] items-center justify-between rounded-[var(--kept-radius-sm)] px-3.5 text-[15px] font-semibold text-[var(--kept-ink-muted)] hover:bg-[var(--kept-surface)] hover:text-[var(--kept-ink)]"
              >
                <span>Sign in</span>
                <span aria-hidden="true" className="text-[14px]">
                  →
                </span>
              </Link>
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
