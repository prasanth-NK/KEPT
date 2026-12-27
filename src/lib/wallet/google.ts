import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { SignJWT, importPKCS8 } from "jose";
import { faceForState, type CardFace } from "@/lib/cards/engine";
import { formatDay } from "@/lib/cards/wallet";
import { cardLocations, type CardState } from "@/lib/pass/types";

/**
 * Google Wallet: build loyalty payloads across all card kinds, sign Save JWTs,
 * and patch/notify saved LoyaltyObjects via the Google Wallet Passes API.
 */
type ServiceAccount = { client_email: string; private_key: string; private_key_id?: string };

export const GOOGLE_MAX_ALERTS_24H = 3;
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_OBJECTS_BASE = "https://walletobjects.googleapis.com/walletobjects/v1";
const GOOGLE_SCOPE = "https://www.googleapis.com/auth/wallet_object.issuer";

export type GoogleSaveResult =
  | { ok: true; url: string; logoUrl: string }
  | { ok: false; reason: "not_configured" | "logo_url_unavailable"; message: string };

export type GoogleKindCopy = {
  programSuffix: string;
  tierLabel: string;
  pointsLabel: string;
  pointsBalance: string;
  textModules: { id: string; header: string; body: string }[];
};

const tokenCache = globalThis as unknown as {
  __keptGoogleToken?: { value: string; expiresAt: number };
};

export function readServiceAccount(): ServiceAccount | null {
  const file = process.env.GOOGLE_WALLET_SA_PATH;
  if (file && fs.existsSync(file)) {
    try {
      return JSON.parse(fs.readFileSync(file, "utf8")) as ServiceAccount;
    } catch {
      return null;
    }
  }
  const b64 = process.env.GOOGLE_WALLET_SA_JSON_BASE64;
  if (b64) {
    try {
      return JSON.parse(Buffer.from(b64, "base64").toString("utf8")) as ServiceAccount;
    } catch {
      return null;
    }
  }
  return null;
}

export function googleIssuerId(): string | null {
  const id = process.env.GOOGLE_WALLET_ISSUER_ID?.trim();
  return id ? id : null;
}

export function googleConfigured(): boolean {
  return Boolean(googleIssuerId() && readServiceAccount());
}

export function googleClassId(issuerId: string, shopSlug: string): string {
  return `${issuerId}.${shopSlug.replace(/[^a-z0-9.-]/gi, "")}`;
}

export function googleObjectId(issuerId: string, serial: string): string {
  return `${issuerId}.${serial.replace(/[^a-z0-9.-]/gi, "")}`;
}

/** Google only loads the logo from a public HTTPS address. Nothing else works. */
export function isPublicHttps(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;

  const host = url.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "[::1]"
  ) {
    return false;
  }
  if (host.endsWith(".local") || host.endsWith(".localhost") || host.endsWith(".internal")) {
    return false;
  }
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) return false;
  return true;
}

type LogoInput = { serial: string; baseUrl: string; version: number };

export function googleLogoUrl(input: LogoInput): string | null {
  const override = process.env.GOOGLE_WALLET_LOGO_URL?.trim();
  if (override) return isPublicHttps(override) ? override : null;

  for (const candidate of [input.baseUrl, process.env.PUBLIC_BASE_URL ?? ""]) {
    const base = candidate.trim().replace(/\/+$/, "");
    if (!isPublicHttps(base)) continue;
    return `${base}/api/wallet/logo/${encodeURIComponent(input.serial)}?v=${input.version}`;
  }
  return null;
}

/** Map all card kinds to clear, consistent Google Wallet class & object labels. */
export function googleCopyForCard(card: CardState, face: CardFace = faceForState(card)): GoogleKindCopy {
  const validUntil = face.endsMs ? formatDay(face.endsMs) : "";
  const messageModule = card.message
    ? [{ id: "message", header: "FROM THE SHOP", body: card.message }]
    : [];

  switch (face.kind) {
    case "coupon":
      return {
        programSuffix: "coupons",
        tierLabel: "Coupon",
        pointsLabel: "COUPON",
        pointsBalance: face.status,
        textModules: [
          { id: "reward", header: "OFFER", body: card.reward },
          { id: "status", header: "STATUS", body: face.status },
          ...(validUntil ? [{ id: "valid", header: "VALID UNTIL", body: validUntil }] : []),
          ...(card.couponDetails ? [{ id: "details", header: "DETAILS", body: card.couponDetails }] : []),
          ...messageModule,
        ],
      };

    case "points":
      return {
        programSuffix: "points",
        tierLabel: "Points card",
        pointsLabel: "POINTS",
        pointsBalance: String(face.earned),
        textModules: [
          { id: "reward", header: "REWARD", body: card.reward },
          { id: "togo", header: "TO GO", body: face.toGo },
          ...messageModule,
        ],
      };

    case "spin": {
      const prizes = (card.spinPrizes ?? []).map((prize) => prize.label).join(", ");
      return {
        programSuffix: "prize wheel",
        tierLabel: "Prize wheel",
        pointsLabel: "STAMPS",
        pointsBalance: `${face.earned} / ${face.total}`,
        textModules: [
          { id: "reward", header: "REWARD", body: card.reward },
          {
            id: "togo",
            header: face.prize ? "PRIZE" : "TO GO",
            body: face.prize ?? (face.ready ? "Spin ready" : face.toGo),
          },
          ...(prizes ? [{ id: "prizes", header: "PRIZES", body: prizes }] : []),
          ...messageModule,
        ],
      };
    }

    case "levels":
      return {
        programSuffix: "levels",
        tierLabel: "Levels card",
        pointsLabel: "LEVEL",
        pointsBalance: face.value,
        textModules: [
          { id: "reward", header: "YOUR PERK", body: face.reward },
          { id: "next", header: "NEXT LEVEL", body: face.nextLevel ?? "Top level" },
          ...messageModule,
        ],
      };

    case "prepaid":
      return {
        programSuffix: "prepaid",
        tierLabel: "Prepaid card",
        pointsLabel: "BALANCE",
        pointsBalance: face.value,
        textModules: [
          { id: "reward", header: "TOP UP", body: card.reward },
          { id: "status", header: "STATUS", body: face.toGo },
          ...messageModule,
        ],
      };

    case "membership":
      return {
        programSuffix: "membership",
        tierLabel: "Membership",
        pointsLabel: "VISITS LEFT",
        pointsBalance: String(face.visitsLeft ?? 0),
        textModules: [
          { id: "reward", header: "PLAN", body: card.reward },
          { id: "renews", header: "RENEWS", body: validUntil || "Not active" },
          { id: "status", header: "STATUS", body: face.toGo },
          ...messageModule,
        ],
      };

    case "pack":
      return {
        programSuffix: "visit pack",
        tierLabel: "Visit pack",
        pointsLabel: "VISITS LEFT",
        pointsBalance: String(face.visitsLeft ?? 0),
        textModules: [
          { id: "reward", header: "PACK", body: card.reward },
          { id: "valid", header: "VALID UNTIL", body: validUntil || "Not active" },
          { id: "status", header: "STATUS", body: face.toGo },
          ...messageModule,
        ],
      };

    case "stamps":
    default:
      return {
        programSuffix: "stamps",
        tierLabel: "Stamp card",
        pointsLabel: "STAMPS",
        pointsBalance: `${face.earned} / ${face.total}`,
        textModules: [
          { id: "reward", header: "REWARD", body: card.reward },
          { id: "togo", header: "TO GO", body: `${Math.max(0, face.total - face.earned)} to go` },
          ...messageModule,
        ],
      };
  }
}

export function buildGooglePayloads(serial: string, card: CardState, issuerId: string, logoUrl: string | null) {
  const cls = googleClassId(issuerId, card.shopSlug);
  const obj = googleObjectId(issuerId, serial);
  const face = faceForState(card);
  const copy = googleCopyForCard(card, face);

  const loyaltyClass = {
    id: cls,
    issuerName: card.shopName,
    programName: `${card.shopName} ${copy.programSuffix}`,
    hexBackgroundColor: card.colors.background,
    ...(logoUrl
      ? {
          programLogo: {
            sourceUri: { uri: logoUrl },
            contentDescription: {
              defaultValue: { language: "en", value: `${card.shopName} logo` },
            },
          },
        }
      : {}),
    localizedIssuerName: { defaultValue: { language: "en", value: card.shopName } },
    localizedProgramName: {
      defaultValue: { language: "en", value: `${card.shopName} ${copy.programSuffix}` },
    },
    rewardsTierLabel: copy.tierLabel,
    reviewStatus: "UNDER_REVIEW",
  };

  const loyaltyObject = {
    id: obj,
    classId: cls,
    state: face.kind === "coupon" && face.used ? "EXPIRED" : "ACTIVE",
    accountName: card.memberName,
    accountId: card.memberCode,
    hexBackgroundColor: card.colors.background,
    barcode: { type: "QR_CODE", value: serial, alternateText: card.memberCode },
    loyaltyPoints: {
      label: copy.pointsLabel,
      balance: { string: copy.pointsBalance },
    },
    textModulesData: copy.textModules,
    ...(cardLocations(card).length > 0
      ? {
          locations: cardLocations(card).map((location) => ({
            latitude: location.latitude,
            longitude: location.longitude,
          })),
        }
      : {}),
  };

  return { cls, obj, loyaltyClass, loyaltyObject, copy };
}

export async function googleSaveUrl(
  serial: string,
  card: CardState,
  logo: LogoInput,
): Promise<GoogleSaveResult> {
  const issuerId = googleIssuerId();
  const sa = readServiceAccount();
  if (!issuerId || !sa) {
    return {
      ok: false,
      reason: "not_configured",
      message:
        "Set GOOGLE_WALLET_ISSUER_ID and the service account key to create a real save link.",
    };
  }

  const logoUrl = googleLogoUrl({ ...logo, serial });
  if (!logoUrl) {
    return {
      ok: false,
      reason: "logo_url_unavailable",
      message:
        "Google must fetch the logo over public HTTPS. Set PUBLIC_BASE_URL to your HTTPS domain, or set GOOGLE_WALLET_LOGO_URL to a public PNG.",
    };
  }

  const { loyaltyClass, loyaltyObject } = buildGooglePayloads(serial, card, issuerId, logoUrl);
  const key = await importPKCS8(sa.private_key, "RS256");
  const jwt = await new SignJWT({
    typ: "savetowallet",
    payload: { loyaltyClasses: [loyaltyClass], loyaltyObjects: [loyaltyObject] },
  })
    .setProtectedHeader({ alg: "RS256", typ: "JWT", kid: sa.private_key_id })
    .setIssuer(sa.client_email)
    .setAudience("google")
    .setIssuedAt()
    .sign(key);

  return { ok: true, url: `https://pay.google.com/gp/v/save/${jwt}`, logoUrl };
}

export async function getGoogleAccessToken(fetchImpl: typeof fetch = fetch): Promise<string | null> {
  const sa = readServiceAccount();
  if (!sa) return null;

  const now = Date.now();
  if (tokenCache.__keptGoogleToken && tokenCache.__keptGoogleToken.expiresAt > now + 60_000) {
    return tokenCache.__keptGoogleToken.value;
  }

  const key = await importPKCS8(sa.private_key, "RS256");
  const assertion = await new SignJWT({ scope: GOOGLE_SCOPE })
    .setProtectedHeader({ alg: "RS256", typ: "JWT", kid: sa.private_key_id })
    .setIssuer(sa.client_email)
    .setSubject(sa.client_email)
    .setAudience(GOOGLE_TOKEN_URL)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(key);

  const response = await fetchImpl(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!response.ok) {
    throw new Error(`Google OAuth token failed (${response.status})`);
  }
  const data = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new Error("Google OAuth response missing access_token");
  }
  const ttlMs = Math.max(60, Number(data.expires_in ?? 3600)) * 1000;
  tokenCache.__keptGoogleToken = { value: data.access_token, expiresAt: now + ttlMs };
  return data.access_token;
}

export async function patchGoogleObject(
  objectId: string,
  loyaltyObject: Record<string, unknown>,
  accessToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: boolean; status: number; error: string | null }> {
  const response = await fetchImpl(
    `${GOOGLE_OBJECTS_BASE}/loyaltyObject/${encodeURIComponent(objectId)}`,
    {
      method: "PATCH",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(loyaltyObject),
    },
  );
  if (response.ok) return { ok: true, status: response.status, error: null };
  const text = (await response.text().catch(() => "")).slice(0, 160);
  return {
    ok: false,
    status: response.status,
    error: `Google Wallet patch failed (${response.status})${text ? `: ${text}` : ""}`,
  };
}

export async function addGoogleAlert(
  objectId: string,
  header: string,
  body: string,
  accessToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: boolean; status: number; error: string | null }> {
  const response = await fetchImpl(
    `${GOOGLE_OBJECTS_BASE}/loyaltyObject/${encodeURIComponent(objectId)}/addMessage`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        message: {
          id: randomUUID(),
          header,
          body,
          messageType: "TEXT_AND_NOTIFY",
        },
      }),
    },
  );
  if (response.ok) return { ok: true, status: response.status, error: null };
  const text = (await response.text().catch(() => "")).slice(0, 160);
  return {
    ok: false,
    status: response.status,
    error: `Google Wallet addMessage failed (${response.status})${text ? `: ${text}` : ""}`,
  };
}
