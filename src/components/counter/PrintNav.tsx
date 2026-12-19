"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/counter/poster", label: "Poster" },
  { href: "/counter/table-tent", label: "Table tent" },
  { href: "/counter/story", label: "Instagram story" },
];

export default function PrintNav() {
  const path = usePathname();

  return (
    <nav className="flex flex-wrap items-center gap-1.5">
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className={`rounded-full px-3 py-1.5 text-[12px] transition ${
            path === link.href ? "bg-lime font-medium text-shopink" : "border border-line bg-panel/70 text-muted hover:text-paper"
          }`}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
