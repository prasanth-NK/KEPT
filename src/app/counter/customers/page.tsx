import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { ensureSeed } from "@/lib/seed";
import { countCustomers, listCustomers } from "@/lib/shops";
import { optedInCustomerCount } from "@/lib/marketing-consent";
import { money } from "@/lib/money";
import CounterPageHeader from "@/components/counter/CounterPageHeader";
import DeleteCustomerButton from "@/components/counter/DeleteCustomerButton";

export const dynamic = "force-dynamic";

function shortDate(ms: number): string {
  if (!ms) return "never";
  return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await ensureSeed();
  const { shop, staff } = await requireStaff();
  const canDelete = staff.role === "owner" || staff.role === "manager";
  const query = (await searchParams).q?.trim() ?? "";
  const [totalCount, customers, optedInCount] = await Promise.all([
    countCustomers(shop.id, query),
    listCustomers(shop.id, query),
    optedInCustomerCount(shop.id),
  ]);
  const description =
    totalCount > customers.length
      ? `${totalCount} ${query ? "matches" : "cards"} in this shop (showing newest ${customers.length}; CSV export downloads all) · ${optedInCount} opted in to messages.`
      : `${totalCount} ${query ? (totalCount === 1 ? "match" : "matches") : totalCount === 1 ? "card" : "cards"} in this shop · ${optedInCount} opted in to messages.`;

  return (
    <>
      <CounterPageHeader
        eyebrow="Customers"
        title="Customers"
        description={description}
      >
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={
              query
                ? `/api/counter/customers/export?q=${encodeURIComponent(query)}`
                : "/api/counter/customers/export"
            }
            download
            className="press rounded-full bg-lime px-4 py-2.5 text-[13.5px] font-semibold text-shopink transition hover:bg-accent-hover"
          >
            Export CSV
          </a>
          <Link
            href="/counter/poster"
            className="rounded-full border border-shopink/15 bg-bg px-4 py-2.5 text-[13.5px] font-medium text-shopink transition hover:bg-sandstone"
          >
            Get the poster
          </Link>
        </div>
      </CounterPageHeader>

      <form method="get" className="mt-5 flex gap-2">
        <input
          name="q"
          defaultValue={query}
          placeholder="Search a name or card code"
          className="w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[15px] text-paper outline-none transition focus:border-lime/60"
        />
        <button
          type="submit"
          className="shrink-0 rounded-xl border border-line px-4 py-2.5 text-[14px] text-muted transition hover:text-paper"
        >
          Search
        </button>
      </form>

      {customers.length === 0 ? (
        <div className="mt-4 rounded-[24px] bg-surface p-6">
          <p className="text-[14px] text-paper/90">
            {query ? "No card matches that." : "No one has joined yet."}
          </p>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
            {query ? "Try the member code from the card." : "Print the poster and put it on the counter."}
          </p>
          <Link href="/counter/poster" className="mt-4 inline-block text-[13.5px] font-medium text-shopink underline decoration-lime decoration-2 underline-offset-2">
            Open the poster →
          </Link>
        </div>
      ) : (
        <div className="mt-4 overflow-hidden rounded-[24px] bg-surface">
          <ul className="divide-y divide-line/70">
            {customers.map((customer) => (
              <li key={customer.serial} className="px-6 py-4">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-[15px] text-paper/90">{customer.memberName}</div>
                    <div className="text-[12px] text-muted">joined {shortDate(customer.createdMs)}</div>
                  </div>
                  <span className="font-mono text-[14px] text-muted">{customer.memberCode}</span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[14px] text-muted">
                  {customer.kind === "points" ? (
                    <span>
                      Points{" "}
                      <span className="text-paper/80">
                        {customer.points ?? 0}/{customer.pointsNeeded ?? 0}
                      </span>
                    </span>
                  ) : customer.kind === "coupon" ? (
                    <span>
                      Coupon{" "}
                      <span className="text-paper/80">
                        {customer.couponUsed
                          ? "used"
                          : customer.validUntilMs && customer.validUntilMs <= Date.now()
                            ? "expired"
                            : "ready"}
                      </span>
                    </span>
                  ) : customer.kind === "prepaid" ? (
                    <span>
                      Balance{" "}
                      <span className="text-paper/80">
                        {money(customer.balanceCents ?? 0)}
                      </span>
                    </span>
                  ) : customer.kind === "membership" ? (
                    <span>
                      Membership{" "}
                      <span className="text-paper/80">
                        {customer.visitsLeft ?? 0}/{customer.visitsPerPeriod ?? 0} visits
                      </span>
                    </span>
                  ) : customer.kind === "pack" ? (
                    <span>
                      Pack{" "}
                      <span className="text-paper/80">
                        {customer.visitsLeft ?? 0}/{customer.packVisits ?? 0} visits
                      </span>
                    </span>
                  ) : customer.kind === "levels" ? (
                    <span>
                      Level visits <span className="text-paper/80">{customer.stamps}</span>
                    </span>
                  ) : customer.kind === "spin" ? (
                    <span>
                      Stamps <span className="text-paper/80">{customer.stamps}/{customer.needed}</span>
                    </span>
                  ) : (
                    <span>
                      Stamps <span className="text-paper/80">{customer.stamps}/{customer.needed}</span>
                    </span>
                  )}
                  <span>
                    Last visit <span className="text-paper/80">{customer.lastStampMs ? shortDate(customer.lastStampMs) : "never"}</span>
                  </span>
                  {customer.referrals > 0 ? (
                    <span>
                      Friends <span className="text-paper/80">{customer.referrals}</span>
                    </span>
                  ) : null}
                  {customer.codeToken && process.env.NODE_ENV !== "production" ? (
                    <Link
                      href={`/card/${customer.serial}/${customer.codeToken}`}
                      target="_blank"
                      className="underline decoration-line underline-offset-4 hover:text-paper"
                    >
                      Code
                    </Link>
                  ) : null}
                  {canDelete ? (
                    <DeleteCustomerButton serial={customer.serial} memberName={customer.memberName} />
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
