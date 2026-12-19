import { logEvent } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Apple Pass Web Service: the phone sends its own logs here. */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as unknown;
    const entries = Array.isArray(body) ? body : [body];
    for (const entry of entries.slice(0, 20)) {
      const record = entry as { message?: unknown; serialNumber?: unknown };
      const message = String(record?.message ?? JSON.stringify(entry)).slice(0, 400);
      const serial = typeof record?.serialNumber === "string" ? record.serialNumber : undefined;
      await logEvent("device", message, serial);
    }
  } catch {
    // A bad log body must not produce an error the phone will retry forever.
  }
  return Response.json({});
}
