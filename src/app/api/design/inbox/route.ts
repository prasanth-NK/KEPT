import { inboxKeyMatches, markDesignRequestDone } from "@/lib/design-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Mark one design request done. The inbox secret is the only key. */
export async function POST(request: Request) {
  let body: { id?: unknown; key?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  if (!inboxKeyMatches(typeof body.key === "string" ? body.key : null)) {
    return Response.json({ error: "not_found" }, { status: 401 });
  }

  const id = typeof body.id === "string" ? body.id : "";
  if (!id) return Response.json({ error: "Which request?" }, { status: 400 });

  const done = await markDesignRequestDone(id);
  if (!done) return Response.json({ error: "That request is not here." }, { status: 404 });
  return Response.json({ ok: true });
}
