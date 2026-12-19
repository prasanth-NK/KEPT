"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useRef } from "react";

const GROUPS = [
  {
    name: "Daily",
    links: [
      { href: "/counter", label: "Counter" },
      { href: "/counter/dashboard", label: "Dashboard" },
      { href: "/counter/customers", label: "Customers" },
    ],
  },
  {
    name: "Grow",
    links: [
      { href: "/counter/marketing", label: "Marketing" },
      { href: "/counter/offers", label: "Offers" },
      { href: "/counter/messages", label: "Messages" },
      { href: "/counter/reviews", label: "Reviews" },
      { href: "/counter/poster", label: "Poster" },
    ],
  },
  {
    name: "Setup",
    links: [
      { href: "/counter/design", label: "Design" },
      { href: "/counter/shop", label: "Shop" },
      { href: "/counter/team", label: "Team" },
      { href: "/counter/plan", label: "Plan" },
    ],
  },
];

export default function CounterNav() {
  const path = usePathname();
  const navRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const nav = navRef.current;
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !active) return;
    const navBox = nav.getBoundingClientRect();
    const activeBox = active.getBoundingClientRect();
    const left =
      nav.scrollLeft +
      activeBox.left -
      navBox.left -
      (nav.clientWidth - activeBox.width) / 2;
    nav.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
  }, [path]);

  return (
    <nav
      ref={navRef}
      aria-label="Counter pages"
      className="counter-nav flex flex-nowrap items-center gap-1 overflow-x-auto rounded-[20px] border border-shopink/10 bg-surface/85 p-1.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {GROUPS.map((group, groupIndex) => (
        <Fragment key={group.name}>
          {groupIndex > 0 ? (
            <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-shopink/10" />
          ) : null}
          {group.links.map((link) => {
            const active = link.href === "/counter" ? path === "/counter" : path.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full px-3.5 text-[12.5px] transition ${
                  active
                    ? "bg-lime font-semibold text-shopink"
                    : "text-muted hover:bg-bg hover:text-shopink"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </Fragment>
      ))}
    </nav>
  );
}
