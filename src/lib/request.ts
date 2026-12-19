import { headers } from "next/headers";

export const DEFAULT_BASE_URL = "http://localhost:3000";

export function baseUrlFrom(headersList: Headers): string {
  const configured = process.env.PUBLIC_BASE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");

  // A request can lie about its host. In production, never build a link from
  // that header: a missing PUBLIC_BASE_URL must fail closed, not send a reset
  // link to an attacker's domain.
  if (process.env.NODE_ENV === "production") return DEFAULT_BASE_URL;

  const host = headersList.get("x-forwarded-host") ?? headersList.get("host");
  if (!host) return DEFAULT_BASE_URL;
  const proto = headersList.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

export function httpDate(ms: number): string {
  return new Date(ms).toUTCString();
}

/** The public base URL, for work that runs outside a request. */
export function serverBaseUrl(): string {
  const configured = process.env.PUBLIC_BASE_URL?.trim();
  return configured ? configured.replace(/\/+$/, "") : DEFAULT_BASE_URL;
}

export async function baseUrl(): Promise<string> {
  return baseUrlFrom(await headers());
}

export type BoundedJsonResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; status: 400 | 413; error: string };

/** Read a JSON body with a hard byte limit before parsing. */
export async function readJsonBody(request: Request, maxBytes: number): Promise<BoundedJsonResult> {
  const headerLength = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(headerLength) && headerLength > maxBytes) {
    return { ok: false, status: 413, error: "Request is too large." };
  }
  if (!request.body) {
    return { ok: false, status: 400, error: "bad_request" };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return { ok: false, status: 413, error: "Request is too large." };
    }
    chunks.push(value);
  }

  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, status: 400, error: "bad_request" };
    }
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, status: 400, error: "bad_request" };
  }
}
