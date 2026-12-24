import Link from "next/link";
import { brand, companyLines, supportEmail } from "@/lib/brand";
import { prepaidEnabled } from "@/lib/cards/prepaid-switch";

const columns = [
  {
    index: "01",
    title: "Product",
    links: [
      { href: "/#how-it-works", label: "How it works" },
      { href: "/features", label: "All features" },
      { href: "/cards", label: "Card types" },
      { href: "/pricing", label: "Pricing" },
      { href: "/#faq", label: "Questions" },
    ],
  },
  {
    index: "02",
    title: "Your shop",
    links: [
      { href: "/signup", label: "Start free" },
      { href: "/design", label: "Free card design" },
      { href: "/staff/login", label: "Shop sign in" },
    ],
  },
  {
    index: "03",
    title: "Help & Legal",
    links: [
      { href: "/support", label: "Support" },
      { href: "/terms", label: "Terms" },
      { href: "/privacy", label: "Privacy" },
      { href: "/refunds", label: "Refunds" },
    ],
  },
] as const;

export default function SiteFooter() {
  const email = supportEmail();
  const company = companyLines();
  return (
    <footer className="no-print mt-12 rounded-t-[40px] bg-sunshine text-shopink sm:rounded-t-[56px]">
      <div className="mx-auto max-w-[1160px] px-5 pt-14 pb-10 sm:px-8 sm:pt-16">
        <div className="grid gap-10 lg:grid-cols-[1.1fr_1.4fr] lg:items-start lg:gap-16">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-shopink/20 bg-shopink/[0.06] px-3 py-1 font-mono text-[10.5px] uppercase tracking-[0.16em] text-shopink">
              Apple Wallet · Google Wallet
            </span>
            <h2 className="mt-5 max-w-[14ch] font-display text-[36px] font-medium leading-[0.95] tracking-[-0.045em] sm:text-[46px]">
              Turn first visits into regulars.
            </h2>
            <p className="mt-3 max-w-[38ch] text-[15px] leading-[1.55] text-shopink/80">
              {brand.tagline} First 100 counter visits are free, with every feature and card kind included.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/signup"
                className="press inline-flex items-center gap-2 rounded-full bg-shopink px-5 py-3 text-[14.5px] font-medium text-wall transition hover:bg-shopink/90"
              >
                <span>Start free</span>
                <span aria-hidden="true">→</span>
              </Link>
              {email ? (
                <a
                  href={`mailto:${email}`}
                  className="press inline-flex items-center rounded-full border border-shopink/25 px-4 py-3 text-[14px] font-medium text-shopink transition hover:border-shopink/60"
                >
                  {email}
                </a>
              ) : null}
            </div>
          </div>

          <div className="grid gap-8 border-t border-shopink/15 pt-8 sm:grid-cols-3 lg:border-t-0 lg:pt-1">
            {columns.map((column) => (
              <div key={column.title}>
                <div className="flex items-center gap-2 border-b border-shopink/15 pb-3">
                  <span className="font-mono text-[10.5px] tracking-[0.16em] text-shopink/80">
                    {column.index}
                  </span>
                  <h3 className="font-display text-[14px] font-semibold tracking-[-0.01em] text-shopink">
                    {column.title}
                  </h3>
                </div>
                <ul className="mt-3.5 space-y-2.5 text-[14.5px]">
                  {column.links.map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className="inline-flex items-center gap-1 text-shopink/80 transition hover:text-shopink hover:underline hover:decoration-shopink/50 hover:underline-offset-4"
                      >
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-4 border-t border-shopink/15 pt-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="font-display text-[56px] font-semibold leading-[0.82] tracking-[-0.06em] text-shopink sm:text-[72px]">
            {brand.name}
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[11px] uppercase tracking-[0.14em] text-shopink/75">
            <span>Zero app downloads</span>
            <span>·</span>
            <span>{prepaidEnabled() ? 8 : 7} card formats</span>
            <span>·</span>
            <span>100 visits free</span>
          </div>
        </div>

        {company.length > 0 ? (
          <p className="mt-6 text-[12.5px] leading-relaxed text-shopink/75">{company.join(" · ")}</p>
        ) : null}
      </div>
    </footer>
  );
}
