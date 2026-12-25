import { currentStaff } from "@/lib/auth";
import { ensureSeed } from "@/lib/seed";
import { listCustomerExportBatch, type CustomerExportRow } from "@/lib/shops";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function csvCell(raw: string | number | null | undefined): string {
  let value = String(raw ?? "");
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) cleanly.
  if (/^[=+\-@\t\r]/.test(value)) value = `'${value}`;
  return `"${value.replace(/"/g, '""')}"`;
}

function formatBirthday(month: number | null, day: number | null): string {
  if (!month || !day) return "";
  return `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const EXPORT_HEADER = [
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
  "Birthday",
  "Review Count",
  "Latest Review Rating",
  "Latest Review Comment",
  "Latest Review Date",
  "Google Review Clicked",
  "Messages Sent",
  "Last Message Date",
  "Last Message Kind",
  "Last Message Text",
];

function csvRow(row: CustomerExportRow): string {
  return [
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
    formatBirthday(row.birthdayMonth, row.birthdayDay),
    row.reviewCount,
    row.lastReviewRating ?? "",
    row.lastReviewComment ?? "",
    row.lastReviewMs ? new Date(row.lastReviewMs).toISOString() : "",
    row.lastReviewGoogleClickedMs ? new Date(row.lastReviewGoogleClickedMs).toISOString() : "",
    row.messageCount,
    row.lastMessageMs ? new Date(row.lastMessageMs).toISOString() : "",
    row.lastMessageKind ?? "",
    row.lastMessageText ?? "",
  ]
    .map(csvCell)
    .join(",");
}

export async function GET(request: Request) {
  await ensureSeed();
  const session = await currentStaff();
  if (!session) return Response.json({ error: "not_signed_in" }, { status: 401 });

  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  const shopId = session.shop.id;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        controller.enqueue(encoder.encode(EXPORT_HEADER.map(csvCell).join(",")));

        let afterCreatedMs: number | null = null;
        let afterSerial: string | null = null;
        const batchSize = 500;

        while (true) {
          const rows = await listCustomerExportBatch(shopId, {
            search: q,
            afterCreatedMs,
            afterSerial,
            batchSize,
          });
          if (rows.length === 0) break;

          const chunk = rows.map((row) => `\r\n${csvRow(row)}`).join("");
          controller.enqueue(encoder.encode(chunk));

          if (rows.length < batchSize) break;
          const tail = rows[rows.length - 1];
          afterCreatedMs = Number(tail.createdMs);
          afterSerial = tail.serial;
        }

        controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${session.shop.slug}-customers.csv"`,
      "cache-control": "no-store",
    },
  });
}
