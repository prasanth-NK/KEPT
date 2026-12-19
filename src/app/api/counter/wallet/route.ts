import { currentStaff } from "@/lib/auth";
import { runWalletAction, type WalletIntent } from "@/lib/counter";
import { baseUrlFrom } from "@/lib/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const INTENTS: WalletIntent[] = ["topup", "charge", "renew", "sellpack", "usevisit"];

/**
 * Staff actions on a prepaid, membership or pack card, as JSON. The counter
 * page uses Server Actions; this route is the same functions for checks and a
 * future scanner.
 */
export async function POST(request: Request) {
  const session = await currentStaff();
  if (!session) return Response.json({ error: "not_signed_in" }, { status: 401 });

  let body: { serial?: unknown; intent?: unknown; amount?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const intent = String(body.intent ?? "") as WalletIntent;
  if (!INTENTS.includes(intent)) return Response.json({ error: "unknown_intent" }, { status: 400 });

  const state = await runWalletAction({
    session,
    serial: String(body.serial ?? ""),
    intent,
    amountText: String(body.amount ?? ""),
    baseUrl: baseUrlFrom(request.headers),
  });

  return Response.json(state, { status: state.error ? 422 : 200 });
}
