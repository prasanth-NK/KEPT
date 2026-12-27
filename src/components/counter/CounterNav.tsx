"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const PRIMARY_LINKS = [
  { href: "/counter", label: "Counter" },
  { href: "/counter/dashboard", label: "Dashboard" },
  { href: "/counter/customers", label: "Customers" },
] as const;

const GROW_LINKS = [
  { href: "/counter/marketing", label: "Marketing", sub: "Send a promotion" },
  { href: "/counter/offers", label: "Offers", sub: "Deals on the card" },
  { href: "/counter/messages", label: "Messages", sub: "History and automations" },
  { href: "/counter/reviews", label: "Reviews", sub: "Private ratings" },
  { href: "/counter/poster", label: "Poster", sub: "Print the join poster" },
] as const;

const SETUP_LINKS = [
  { href: "/counter/design", label: "Card design", sub: "Colours and reward" },
  { href: "/counter/shop", label: "Shop", sub: "Name and details" },
  { href: "/counter/team", label: "Team", sub: "Staff logins" },
  { href: "/counter/plan", label: "Plan", sub: "Plan and billing" },
] as const;

export default function CounterNav() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [path]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  const isActive = (href: string) => (href === "/counter" ? path === "/counter" : path.startsWith(href));
  const inMore = [...GROW_LINKS, ...SETUP_LINKS].some((item) => isActive(item.href));

  return (
    <div ref={wrapRef} className="relative flex items-center gap-1.5">
      {/* Desktop/tablet primary pills */}
      <nav aria-label="Counter pages" className="flex items-center gap-1">
        {PRIMARY_LINKS.map((link) => {
          const active = isActive(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={`min-h-[40px] items-center whitespace-nowrap rounded-full px-4 text-[14px] transition-colors ${
                link.href === "/counter" ? "inline-flex" : "hidden md:inline-flex"
              } ${
                active
                  ? "bg-[var(--kept-green)] font-bold text-[var(--kept-ink)]"
                  : "font-semibold text-[var(--kept-ink-muted)] hover:bg-[var(--kept-surface)] hover:text-[var(--kept-ink)]"
              }`}
            >
              {link.label}
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="counter-more-menu"
          className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[14px] font-semibold transition-colors ${
            open || inMore
              ? "bg-[var(--kept-ink)] text-white"
              : "border border-[var(--kept-border-strong)] bg-[var(--kept-bg)] text-[var(--kept-ink)] hover:bg-[var(--kept-surface)] md:border-transparent"
          }`}
        >
          <span className="md:hidden">Menu {open ? "▲" : "▼"}</span>
          <span className="hidden md:inline">More {open ? "▲" : "▼"}</span>
        </button>
      </nav>

      {/* Dropdown kept in SSR DOM with hidden attr so subpage links remain discoverable */}
      <div
        id="counter-more-menu"
        hidden={!open}
        className="absolute right-0 top-[calc(100%+10px)] z-50 w-[min(92vw,420px)] rounded-[20px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-4 shadow-[var(--kept-shadow-card)]"
      >
        <div className="mb-3 flex items-center justify-between border-b border-[var(--kept-border)] pb-2.5">
          <span className="text-[14px] font-extrabold text-[var(--kept-ink)]">Menu</span>
          <span className="text-[12.5px] text-[var(--kept-ink-muted)]">Staff navigation</span>
        </div>

        {/* Mobile-only quick switchers for Dashboard & Customers */}
        <div className="mb-3 grid grid-cols-2 gap-2 md:hidden">
          {PRIMARY_LINKS.filter((l) => l.href !== "/counter").map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className={`flex min-h-[44px] items-center justify-center rounded-[12px] border text-[14px] font-semibold ${
                isActive(link.href)
                  ? "border-[var(--kept-ink)] bg-[var(--kept-green)] text-[var(--kept-ink)]"
                  : "border-[var(--kept-border)] bg-[var(--kept-surface)] text-[var(--kept-ink)]"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 px-2.5 text-[12px] font-bold text-[var(--kept-ink-muted)]">
              Grow
            </div>
            <div className="space-y-1">
              {GROW_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className={`flex min-h-[44px] items-center justify-between rounded-[12px] px-2.5 py-1.5 transition-colors ${
                    isActive(item.href)
                      ? "bg-[var(--kept-green-soft)] text-[var(--kept-ink)]"
                      : "hover:bg-[var(--kept-surface)]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[14px] font-bold leading-tight text-[var(--kept-ink)]">
                      {item.label}
                    </div>
                    <div className="text-[12px] text-[var(--kept-ink-muted)]">{item.sub}</div>
                  </div>
                  <span aria-hidden="true" className="text-[14px] text-[var(--kept-ink-muted)]">
                    ›
                  </span>
                </Link>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 px-2.5 text-[12px] font-bold text-[var(--kept-ink-muted)]">
              Set up
            </div>
            <div className="space-y-1">
              {SETUP_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className={`flex min-h-[44px] items-center justify-between rounded-[12px] px-2.5 py-1.5 transition-colors ${
                    isActive(item.href)
                      ? "bg-[var(--kept-green-soft)] text-[var(--kept-ink)]"
                      : "hover:bg-[var(--kept-surface)]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[14px] font-bold leading-tight text-[var(--kept-ink)]">
                      {item.label}
                    </div>
                    <div className="text-[12px] text-[var(--kept-ink-muted)]">{item.sub}</div>
                  </div>
                  <span aria-hidden="true" className="text-[14px] text-[var(--kept-ink-muted)]">
                    ›
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
