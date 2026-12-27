import { clientIpFrom, take } from "@/lib/rate-limit";
import { DEMO_SERIAL, checkCardToken, getCard, logEvent } from "@/lib/repo";
import { baseUrlFrom } from "@/lib/request";
import { googleSaveUrl } from "@/lib/wallet/google";
import { markGoogleCardSaved } from "@/lib/wallet/google-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: { params: Promise<{ serial: string }> }) {
  const { serial } = await ctx.params;
  const verdict = await take(`google-pass:${clientIpFrom(request.headers)}`, 60, 60_000);
  if (!verdict.ok) {
    return Response.json(
      { error: "too_many_requests" },
      { status: 429, headers: { "retry-after": String(verdict.retryAfter) } },
    );
  }

  const card = await getCard(serial);
  if (!card) return Response.json({ error: "not_found" }, { status: 404 });
  const token = new URL(request.url).searchParams.get("token") ?? request.headers.get("x-card-token");
  if (serial !== DEMO_SERIAL && !checkCardToken(card, token)) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  const result = await googleSaveUrl(serial, card.content, {
    serial,
    baseUrl: baseUrlFrom(request.headers),
    version: card.version,
  });

  if (!result.ok) {
    return Response.json(
      {
        error: result.reason,
        message:
          process.env.NODE_ENV === "production"
            ? "Google Wallet is not configured."
            : result.message,
        logoUrl: null,
      },
      { status: 503 },
    );
  }

  await markGoogleCardSaved(serial);
  await logEvent("google", `Google Wallet save link opened (logo ${result.logoUrl})`, serial);
  return Response.redirect(result.url, 302);
}
