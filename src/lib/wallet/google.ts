import fs from "node:fs";
import { SignJWT, importPKCS8 } from "jose";
import { faceForState } from "@/lib/cards/engine";
import { cardLocations, type CardState } from "@/lib/pass/types";

/**
 * Google Wallet: build a signed JWT and send the customer to the save link.
 *
 * The class and the object travel in the same JWT, so we do not need an extra
 * API call to create the class first.
 */
type ServiceAccount = { client_email: string; private_key: string; private_key_id?: string };

export type GoogleSaveResult =
  | { ok: true; url: string; logoUrl: string }
  | { ok: false; reason: "not_configured" | "logo_url_unavailable"; message: string };

function readServiceAccount(): ServiceAccount | null {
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

function classId(issuerId: string, card: CardState) {
  return `${issuerId}.${card.shopSlug.replace(/[^a-z0-9.-]/gi, "")}`;
}

function objectId(issuerId: string, serial: string) {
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

/**
 * Pick the logo URL that goes into the JWT. Order:
 *
 * 1. GOOGLE_WALLET_LOGO_URL, if you host the image somewhere else.
 * 2. The host of the current request. This is the live public host, so it
 *    works even when PUBLIC_BASE_URL is empty or out of date.
 * 3. PUBLIC_BASE_URL, the configured public URL.
 *
 * If none is public HTTPS, return null. A relative URL, localhost or plain
 * HTTP makes Google drop the image, and a missing logo can stop the save.
 */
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

  const cls = classId(issuerId, card);
  const obj = objectId(issuerId, serial);
  const face = faceForState(card);
  const total = face.total;
  const earned = face.earned;
  const coupon = face.coupon;
  const points = face.kind === "points";
  const couponStatus = face.status;
  const validUntil = face.endsMs ? new Date(face.endsMs).toISOString().slice(0, 10) : "";

  const loyaltyClass = {
    id: cls,
    issuerName: card.shopName,
    programName: `${card.shopName} ${coupon ? "coupons" : points ? "points" : "stamps"}`,
    hexBackgroundColor: card.colors.background,
    programLogo: {
      sourceUri: { uri: logoUrl },
      contentDescription: {
        defaultValue: { language: "en", value: `${card.shopName} logo` },
      },
    },
    localizedIssuerName: { defaultValue: { language: "en", value: card.shopName } },
    localizedProgramName: {
      defaultValue: { language: "en", value: `${card.shopName} ${coupon ? "coupons" : points ? "points" : "stamps"}` },
    },
    rewardsTierLabel: coupon ? "Coupon" : points ? "Points card" : "Stamp card",
    reviewStatus: "UNDER_REVIEW",
  };

  const loyaltyObject = {
    id: obj,
    classId: cls,
    state: "ACTIVE",
    accountName: card.memberName,
    accountId: card.memberCode,
    hexBackgroundColor: card.colors.background,
    barcode: { type: "QR_CODE", value: serial, alternateText: card.memberCode },
    loyaltyPoints: coupon
      ? {
          label: "COUPON",
          balance: { string: face.ready ? "1" : "0" },
        }
      : {
          label: points ? "POINTS" : "STAMPS",
          balance: { string: String(earned) },
        },
    textModulesData: coupon
      ? [
          { id: "reward", header: "OFFER", body: card.reward },
          { id: "status", header: "STATUS", body: couponStatus },
          ...(validUntil ? [{ id: "valid", header: "VALID UNTIL", body: validUntil }] : []),
          ...(card.couponDetails ? [{ id: "details", header: "DETAILS", body: card.couponDetails }] : []),
          ...(card.message ? [{ id: "message", header: "FROM THE SHOP", body: card.message }] : []),
        ]
      : [
          { id: "reward", header: "REWARD", body: card.reward },
          { id: "togo", header: "TO GO", body: points ? face.toGo : `${total - earned} to go` },
          ...(card.message ? [{ id: "message", header: "FROM THE SHOP", body: card.message }] : []),
        ],
    ...(cardLocations(card).length > 0
      ? {
          locations: cardLocations(card).map((location) => ({
            latitude: location.latitude,
            longitude: location.longitude,
          })),
        }
      : {}),
  };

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
