import { supportEmail, usesDemoSupportEmail } from "@/lib/brand";
import { db } from "@/lib/db";
import { startMessageRunner } from "@/lib/messages/runner";
import { loadSigner } from "@/lib/pass/certs";
import { apnsConfig } from "@/lib/wallet/apns";
import { googleConfigured, googleIssuerId } from "@/lib/wallet/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Honest readiness probe: verifies a live database query and pass signer. */
export async function GET() {
  startMessageRunner();

  const expose = process.env.NODE_ENV !== "production";
  let database = false;
  let databaseError = "";
  try {
    const handle = await db();
    await handle.query("select 1");
    database = true;
  } catch (error) {
    databaseError = expose && error instanceof Error ? error.message : "database_unavailable";
  }

  let signer: "apple" | "dev" | "error" = "error";
  let passTypeId = "";
  let signerError = "";
  try {
    const loaded = loadSigner();
    signer = loaded.mode;
    passTypeId = loaded.passTypeId;
  } catch (error) {
    signerError = expose && error instanceof Error ? error.message : "signer_unavailable";
  }

  const ok = database && signer !== "error";

  // Settings the operator should fill in. A warning never changes ok or the status.
  const warnings: string[] = [];
  if (usesDemoSupportEmail()) {
    warnings.push("SUPPORT_EMAIL is not set. This test site shows a demo support address.");
  } else if (!supportEmail()) {
    warnings.push("SUPPORT_EMAIL is not set. Pages, the poster and wallet passes show no support address.");
  }

  return Response.json(
    {
      ok,
      warnings,
      database,
      databaseError,
      signer,
      signerError,
      passTypeId,
      google: googleConfigured(),
      googleIssuerId: googleIssuerId(),
      apns: Boolean(apnsConfig()),
      time: new Date().toISOString(),
    },
    { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
