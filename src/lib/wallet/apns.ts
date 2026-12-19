import fs from "node:fs";
import http2 from "node:http2";
import { SignJWT, importPKCS8, type KeyLike } from "jose";

/**
 * Apple push for pass updates.
 *
 * A push carries no content. It only wakes the phone, and the phone then asks
 * our web service for the latest pass. Token auth (ES256 .p8 key).
 */
type ApnsConfig = { keyPem: string; keyId: string; teamId: string; host: string };

let cachedToken: { value: string; expiresAt: number } | null = null;

function readKey(): string | null {
  const inline = process.env.APPLE_APNS_KEY;
  if (inline && inline.includes("BEGIN")) return inline.replace(/\\n/g, "\n");
  const file = process.env.APPLE_APNS_KEY_PATH;
  if (file && fs.existsSync(file)) return fs.readFileSync(file, "utf8");
  return null;
}

export function apnsConfig(): ApnsConfig | null {
  const keyPem = readKey();
  const keyId = process.env.APPLE_APNS_KEY_ID;
  const teamId = process.env.APPLE_APNS_TEAM_ID;
  if (!keyPem || !keyId || !teamId) return null;
  return {
    keyPem,
    keyId,
    teamId,
    host: process.env.APNS_HOST || "https://api.push.apple.com",
  };
}

async function authToken(cfg: ApnsConfig): Promise<string> {
  const now = Date.now();
  if (cachedToken && cachedToken.expiresAt > now) return cachedToken.value;

  const key: KeyLike = await importPKCS8(cfg.keyPem, "ES256");
  const value = await new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: cfg.keyId })
    .setIssuer(cfg.teamId)
    .setIssuedAt()
    .sign(key);

  cachedToken = { value, expiresAt: now + 50 * 60 * 1000 };
  return value;
}

export type PushResult = {
  ok: boolean;
  skipped?: boolean;
  status?: number;
  reason?: string;
};

export async function sendPassUpdate(pushToken: string, passTypeId: string): Promise<PushResult> {
  const cfg = apnsConfig();
  if (!cfg) return { ok: false, skipped: true, reason: "APNs key is not configured" };

  let client: http2.ClientHttp2Session | null = null;
  try {
    const jwt = await authToken(cfg);
    client = http2.connect(cfg.host);

    const status = await new Promise<number>((resolve, reject) => {
      const req = client!.request({
        ":method": "POST",
        ":path": `/3/device/${pushToken}`,
        authorization: `bearer ${jwt}`,
        "apns-topic": passTypeId,
        "apns-push-type": "background",
        "apns-priority": "5",
        "content-type": "application/json",
      });

      let code = 0;
      let body = "";

      req.setEncoding("utf8");
      req.on("response", (headers) => {
        code = Number(headers[":status"] ?? 0);
      });
      req.on("data", (chunk) => {
        body += chunk;
      });
      req.on("end", () => {
        if (code >= 200 && code < 300) return resolve(code);
        if (code === 410) return reject(Object.assign(new Error("Unregistered"), { status: 410 }));
        reject(Object.assign(new Error(body || `APNs ${code}`), { status: code }));
      });
      req.on("error", reject);

      const timer = setTimeout(() => {
        req.close();
        reject(new Error("APNs timed out"));
      }, 8000);

      req.on("close", () => clearTimeout(timer));

      req.end("{}");
    });

    return { ok: true, status };
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return { ok: false, status: err.status, reason: err.message ?? "APNs error" };
  } finally {
    client?.close();
  }
}
