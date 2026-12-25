import { currentStaff } from "@/lib/auth";
import { deleteCardByShop } from "@/lib/cards/delete";
import { ensureSeed } from "@/lib/seed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  await ensureSeed();
  const session = await currentStaff();
  if (!session) return Response.json({ error: "not_signed_in" }, { status: 401 });

  if (session.staff.role !== "owner" && session.staff.role !== "manager") {
    return Response.json(
      { error: "Only an owner or manager can delete a customer card." },
      { status: 403 },
    );
  }

  let body: { serial?: unknown } = {};
  try {
    body = (await request.json()) as { serial?: unknown };
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  const serial = String(body.serial ?? "").trim();
  if (!serial) {
    return Response.json({ error: "Choose a customer card to delete." }, { status: 400 });
  }

  const result = await deleteCardByShop(session.shop.id, serial);
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: 404 });
  }

  return Response.json({ ok: true });
}
