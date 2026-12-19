import { submitReview } from "@/lib/reviews";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The rating form and the check script use the same function. */
export async function POST(request: Request) {
  let body: { id?: unknown; token?: unknown; rating?: unknown; comment?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await submitReview({
    id: String(body.id ?? ""),
    token: String(body.token ?? ""),
    rating: Number(body.rating ?? 0),
    comment: String(body.comment ?? ""),
    now: Date.now(),
  });

  return Response.json(result, { status: result.ok ? 200 : 422 });
}
