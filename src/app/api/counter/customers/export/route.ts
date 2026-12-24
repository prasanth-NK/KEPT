import { currentStaff } from "@/lib/auth";
import { ensureSeed } from "@/lib/seed";
import { listCustomers } from "@/lib/shops";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function csvCell(raw: string | number | null | undefined): string {
  let value = String(raw ?? "");
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) cleanly.
  if (/^[=+\-@\t\r]/.test(value)) value = `'${value}`;
  return `"${value.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  await ensureSeed();
  const session = await currentStaff();
  if (!session) return Response.json({ error: "not_signed_in" }, { status: 401 });

  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  const rows = await listCustomers(session.shop.id, q, 5000);
  const header = [
    "Member Name",
    "Member Code",
    "Card Type",
    "Stamps",
    "Stamps Needed",
    "Points",
    "Balance GBP",
    "Visits Left",
    "Referrals",
    "Joined Date",
    "Last Visit Date",
  ];

  const lines = [
    header.map(csvCell).join(","),
    ...rows.map((row) =>
      [
        row.memberName,
        row.memberCode,
        row.kind,
        row.stamps,
        row.needed,
        row.points ?? "",
        row.balanceCents !== null ? (row.balanceCents / 100).toFixed(2) : "",
        row.visitsLeft ?? "",
        row.referrals,
        row.createdMs ? new Date(row.createdMs).toISOString() : "",
        row.lastStampMs ? new Date(row.lastStampMs).toISOString() : "",
      ]
        .map(csvCell)
        .join(","),
    ),
  ];

  return new Response(lines.join("\r\n"), {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${session.shop.slug}-customers.csv"`,
      "cache-control": "no-store",
    },
  });
}
