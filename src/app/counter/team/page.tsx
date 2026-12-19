import StaffForm from "@/components/StaffForm";
import CounterPageHeader from "@/components/counter/CounterPageHeader";
import { requireStaff } from "@/lib/auth";
import { ensureSeed } from "@/lib/seed";
import { listStaff } from "@/lib/shops";
import { pendingInvites } from "@/lib/staff-tokens";

export const dynamic = "force-dynamic";

function roleLabel(role: string): string {
  if (role === "owner") return "owner";
  if (role === "manager") return "manager";
  return "staff";
}

export default async function TeamPage() {
  await ensureSeed();
  const { shop, staff } = await requireStaff();
  const team = await listStaff(shop.id);
  const pending = staff.role === "owner" ? await pendingInvites(shop.id) : [];

  return (
    <>
      <CounterPageHeader
        eyebrow="Team"
        title="Team"
        description="Each person has their own login. Every visit records who added it."
      />

      <ul className="mt-4 divide-y divide-shopink/10 rounded-[24px] bg-surface px-6">
        {team.map((member) => (
          <li key={member.id} className="flex items-center justify-between gap-4 py-4">
            <div className="min-w-0">
              <div className="truncate text-[15px]">{member.name}</div>
              <div className="truncate font-mono text-[12px] text-muted">{member.email}</div>
            </div>
            <span className="shrink-0 rounded-full border border-line px-2.5 py-1 text-[10.5px] uppercase tracking-[0.14em] text-muted">
              {roleLabel(member.role)}
            </span>
          </li>
        ))}
      </ul>

      {pending.length > 0 ? (
        <section className="mt-4 rounded-[32px] border border-line bg-surface/70 p-5">
          <h2 className="text-[10.5px] uppercase tracking-[0.2em] text-muted">Waiting to join</h2>
          <ul className="mt-3 space-y-2">
            {pending.map((invite) => (
              <li key={invite.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[12.5px] text-muted">{invite.email}</span>
                <span className="text-[11.5px] text-muted">
                  {roleLabel(invite.role)} · until{" "}
                  {new Date(invite.expires_ms).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                  })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <StaffForm canAdd={staff.role === "owner"} />
    </>
  );
}
