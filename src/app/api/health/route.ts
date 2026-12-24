import { supportEmail, usesDemoSupportEmail } from "@/lib/brand";
import { db } from "@/lib/db";
import { startMessageRunner } from "@/lib/messages/runner";
import { loadSigner } from "@/lib/pass/certs";
import { apnsConfig } from "@/lib/wallet/apns";
import { googleConfigured, googleIssuerId } from "@/lib/wallet/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A small probe for uptime checks and for the status row in the UI. */
export async function GET() {
  // Fly calls this every 30 seconds. That is a reliable boot for the worker,
  // even when no one opens a page after a restart.
  startMessageRunner();

  // Keep internal paths and settings out of the public probe in production.
  const expose = process.env.NODE_ENV !== "production";
  let database = false;
  let databaseError = "";
  try {
    await db();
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

  // Settings the operator should fill in. A warning never changes ok or the status.
  const warnings: string[] = [];
  if (usesDemoSupportEmail()) {
    warnings.push("SUPPORT_EMAIL is not set. This test site shows a demo support address.");
  } else if (!supportEmail()) {
    warnings.push("SUPPORT_EMAIL is not set. Pages, the poster and wallet passes show no support address.");
  }

  return Response.json(
    {
      ok: database && signer !== "error",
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
    { headers: { "cache-control": "no-store" } },
  );
}
