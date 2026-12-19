import { signInStaff } from "@/lib/auth";
import { ensureSeed } from "@/lib/seed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * JSON sign-in for the counter check script and future native clients.
 * The page form uses the same signInStaff function through a Server Action.
 */
export async function POST(request: Request) {
  await ensureSeed();

  let body: { email?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await signInStaff(String(body.email ?? ""), String(body.password ?? ""));
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: 401 });
  }

  return Response.json({ ok: true });
}
