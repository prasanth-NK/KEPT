import { timingSafeEqual } from "node:crypto";
import { runScheduledJobs } from "@/lib/messages/runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function constantTimeMatch(expected: string, actual: string): boolean {
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(actual, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function presentedSecret(request: Request): string {
  const auth = request.headers.get("authorization") ?? "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return (request.headers.get("x-cron-secret") ?? "").trim();
}

async function handleCron(request: Request) {
  const configured = process.env.CRON_SECRET?.trim() ?? "";
  const isProd = process.env.NODE_ENV === "production";

  if (!configured) {
    if (isProd) {
      return Response.json({ ok: false, error: "cron_not_configured" }, { status: 503 });
    }
    const summary = await runScheduledJobs(Date.now(), { respectQuietHours: true });
    return Response.json({ ok: true, ...summary }, { headers: { "cache-control": "no-store" } });
  }

  const secret = presentedSecret(request);
  if (!secret || !constantTimeMatch(configured, secret)) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const summary = await runScheduledJobs(Date.now(), { respectQuietHours: true });
  return Response.json({ ok: true, ...summary }, { headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  return handleCron(request);
}
