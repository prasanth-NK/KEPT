"use client";

import Link from "next/link";
import { useState } from "react";
import { brand } from "@/lib/brand";

const links = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/features", label: "Features" },
  { href: "/cards", label: "Card types" },
  { href: "/pricing", label: "Pricing" },
  { href: "/support", label: "Questions" },
] as const;

type Props = {
  active?: string;
};

export default function SiteHeader({ active }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <header className="no-print sticky top-3 z-[200] mx-auto w-full max-w-[1160px] px-4 sm:px-6">
      <div className="material rounded-full border border-shopink/14 bg-sheet/88 px-3 py-2 shadow-[0_14px_34px_-24px_rgba(20,20,16,0.28)] backdrop-blur-md">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2.5 rounded-full py-1 pl-1 pr-2.5 transition hover:opacity-85"
          >
            <span className="grid h-8 w-8 place-items-center rounded-[11px] bg-lime shadow-[inset_0_-1px_0_rgba(20,20,16,0.12)]">
              <span className="h-2.5 w-2.5 rounded-full bg-shopink" />
            </span>
            <span className="font-display text-[17px] font-semibold leading-none tracking-[-0.035em] text-shopink">
              {brand.name}
            </span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
            {links.map((item) => {
              const isActive = active === item.label;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13.5px] font-medium transition ${
                    isActive
                      ? "bg-shopink text-wall"
                      : "text-quiet hover:bg-shopink/[0.06] hover:text-shopink"
                  }`}
                >
                  {isActive ? <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-lime" /> : null}
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/staff/login"
              className="hidden rounded-full px-3 py-2 text-[13.5px] font-medium text-quiet transition hover:text-shopink lg:inline-flex"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="press inline-flex items-center gap-2 rounded-full bg-lime px-4 py-2 text-[13.5px] font-semibold text-shopink transition hover:bg-accent-hover"
            >
              <span>Start free</span>
              <span aria-hidden="true" className="text-[14px] leading-none">
                →
              </span>
            </Link>

            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              aria-expanded={open}
              aria-controls="site-mobile-nav"
              aria-label={open ? "Close menu" : "Open menu"}
              className="grid h-9 w-9 place-items-center rounded-full border border-shopink/15 bg-wall/65 text-shopink transition hover:border-shopink/35 md:hidden"
            >
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden="true">
                {open ? (
                  <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
                ) : (
                  <path d="M3.5 6.5h13M3.5 13.5h13" strokeLinecap="round" />
                )}
              </svg>
            </button>
          </div>
        </div>
      </div>

      {open ? (
        <div
          id="site-mobile-nav"
          className="mt-2 rounded-[26px] border border-shopink/15 bg-sheet p-4 shadow-[0_24px_48px_-24px_rgba(20,20,16,0.28)] md:hidden"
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
                  className={`flex items-center justify-between rounded-[14px] px-3.5 py-2.5 text-[15px] font-medium transition ${
                    isActive ? "bg-shopink text-wall" : "text-shopink hover:bg-wall"
                  }`}
                >
                  <span>{item.label}</span>
                  <span aria-hidden="true" className="font-mono text-[11px] opacity-60">
                    →
                  </span>
                </Link>
              );
            })}
            <div className="mt-2 border-t border-shopink/12 pt-3">
              <Link
                href="/staff/login"
                onClick={() => setOpen(false)}
                className="flex items-center justify-between rounded-[14px] px-3.5 py-2.5 text-[14px] font-medium text-quiet hover:bg-wall hover:text-shopink"
              >
                <span>Shop sign in</span>
                <span aria-hidden="true" className="font-mono text-[11px]">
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
