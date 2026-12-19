import { deleteCard } from "@/lib/cards/delete";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Dev only: run the member delete path, so a check can prove it cleans up. */
export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "not_available" }, { status: 404 });
  }

  let body: { serial?: unknown; token?: unknown };
  try {
    body = (await request.json()) as { serial?: unknown; token?: unknown };
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await deleteCard(String(body.serial ?? ""), String(body.token ?? ""));
  return Response.json(result, { status: result.ok ? 200 : 422 });
}
