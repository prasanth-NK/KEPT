import { renderPass } from "@/lib/pass/service";
import { clientIpFrom, take } from "@/lib/rate-limit";
import { DEMO_SERIAL, checkCardToken, getCard } from "@/lib/repo";
import { baseUrlFrom, httpDate } from "@/lib/request";
import { ensureSeed } from "@/lib/seed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The download the "Add to Apple Wallet" button points at. */
export async function GET(request: Request, ctx: { params: Promise<{ serial: string }> }) {
  const { serial } = await ctx.params;
  const verdict = await take(`pass:${clientIpFrom(request.headers)}`, 60, 60_000);
  if (!verdict.ok) {
    return Response.json(
      { error: "too_many_requests" },
      { status: 429, headers: { "retry-after": String(verdict.retryAfter) } },
    );
  }

  if (serial === DEMO_SERIAL) await ensureSeed();

  const card = await getCard(serial);
  if (!card) return Response.json({ error: "not_found" }, { status: 404 });
  const token = new URL(request.url).searchParams.get("token") ?? request.headers.get("x-card-token");
  if (serial !== DEMO_SERIAL && !checkCardToken(card, token)) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  try {
    const pass = await renderPass(serial, baseUrlFrom(request.headers));
    if (!pass) return Response.json({ error: "not_found" }, { status: 404 });

    return new Response(new Uint8Array(pass.bytes), {
      status: 200,
      headers: {
        "content-type": "application/vnd.apple.pkpass",
        "content-disposition": `attachment; filename="${serial.replace(/[^A-Za-z0-9._-]/g, "_")}.pkpass"`,
        "last-modified": httpDate(pass.updatedMs),
        "cache-control": "no-store",
        etag: `"v${pass.version}"`,
      },
    });
  } catch (error) {
    // Do not send certificate paths or other internals to the browser.
    console.error("pass build failed:", error);
    return Response.json({ error: "pass_build_failed" }, { status: 500 });
  }
}
