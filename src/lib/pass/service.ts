import JSZip from "jszip";
import { supportEmail } from "@/lib/brand";
import { getShopAssets, type ShopAsset } from "@/lib/design";
import { decodePng, type Canvas } from "@/lib/png";
import { getCard, getCachedPass, logEvent, putCachedPass } from "@/lib/repo";
import type { BuildInfo } from "./types";
import { loadSigner } from "./certs";
import { buildImages } from "./images";
import { buildPassJson } from "./passjson";
import { buildManifest, signManifest } from "./sign";

export function toBuildInfo(pass: RenderedPass): BuildInfo {
  return {
    version: pass.version,
    updatedMs: pass.updatedMs,
    ms: pass.ms,
    cached: pass.cached,
    sizeKb: Math.round(pass.bytes.length / 1024),
    mode: pass.mode,
    passTypeId: pass.passTypeId,
    webServiceUrl: `${pass.baseUrl}/api`,
  };
}

export type RenderedPass = {
  bytes: Buffer;
  version: number;
  updatedMs: number;
  baseUrl: string;
  ms: number;
  cached: boolean;
  mode: "apple" | "dev";
  passTypeId: string;
};

/**
 * Build, sign and zip one pass. Result is cached by (serial, version, baseUrl)
 * so a re-download is a single row read, not a rebuild.
 */
/** A broken stored image must not stop a pass from building. */
function decodeAsset(asset: ShopAsset | null): Canvas | undefined {
  if (!asset) return undefined;
  try {
    return decodePng(asset.png);
  } catch {
    return undefined;
  }
}

export async function renderPass(serial: string, baseUrl: string): Promise<RenderedPass | null> {
  const card = await getCard(serial);
  if (!card) return null;

  const signer = loadSigner();
  const cached = await getCachedPass(serial);
  if (cached && cached.version === card.version && cached.baseUrl === baseUrl) {
    return {
      bytes: Buffer.from(cached.bytes, "base64"),
      version: card.version,
      updatedMs: card.updated_ms,
      baseUrl,
      ms: cached.buildMs,
      cached: true,
      mode: signer.mode,
      passTypeId: signer.passTypeId,
    };
  }

  const started = Date.now();

  const pictures: { logo?: Canvas; photo?: Canvas } = {};
  if (card.shop_id) {
    const assets = await getShopAssets(card.shop_id);
    pictures.logo = decodeAsset(assets.logo);
    pictures.photo = decodeAsset(assets.photo);
  }

  const passJson = buildPassJson({
    card: card.content,
    serial: card.serial,
    passTypeId: signer.passTypeId,
    teamId: signer.teamId,
    webServiceUrl: `${baseUrl}/api`,
    authenticationToken: card.auth_token,
    supportEmail: supportEmail(),
    codeUrl: card.code_token ? `${baseUrl}/card/${card.serial}/${card.code_token}` : undefined,
    silent: Boolean(card.silent_update),
  });

  const files: Record<string, Buffer> = {
    ...buildImages(card.content, pictures),
    "pass.json": Buffer.from(JSON.stringify(passJson), "utf8"),
  };

  const manifest = buildManifest(files);
  const signature = signManifest(manifest, signer.certs);

  const zip = new JSZip();
  for (const [name, buffer] of Object.entries(files)) zip.file(name, buffer);
  zip.file("manifest.json", manifest);
  zip.file("signature", signature);

  const bytes = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });

  const ms = Date.now() - started;
  await putCachedPass(serial, card.version, baseUrl, bytes, ms);
  await logEvent("render", `Pass v${card.version} built and signed (${Math.round(bytes.length / 1024)} KB)`, serial);

  return {
    bytes,
    version: card.version,
    updatedMs: card.updated_ms,
    baseUrl,
    ms,
    cached: false,
    mode: signer.mode,
    passTypeId: signer.passTypeId,
  };
}
