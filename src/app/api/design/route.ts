import { SHOP_KINDS } from "@/lib/design-kinds";
import {
  createDesignRequest,
  MAX_TOTAL_BYTES,
  parseAsset,
  type DesignRequestAsset,
} from "@/lib/design-request";
import { readJsonBody } from "@/lib/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_JSON_BYTES = 5_500_000;

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function clean(value: unknown, max: number): string {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max + 1);
}

function longText(value: unknown, max: number): string {
  return String(value ?? "").trim().slice(0, max + 1);
}

/** The public form on /design. It only stores the request. A person replies. */
export async function POST(request: Request) {
  const parsed = await readJsonBody(request, MAX_JSON_BYTES);
  if (!parsed.ok) {
    return Response.json({ error: parsed.error }, { status: parsed.status });
  }
  const body = parsed.data;

  const shopName = clean(body.shopName, 60);
  const contactName = clean(body.contactName, 60);
  const email = clean(body.email, 120).toLowerCase();
  const shopKind = clean(body.shopKind, 40);
  const instagram = clean(body.instagram, 60).replace(/^@+/, "");
  const reward = clean(body.reward, 80);
  const notes = longText(body.notes, 500);

  if (shopName.length < 2) {
    return Response.json({ error: "Type your shop name." }, { status: 400 });
  }
  if (contactName.length < 1) {
    return Response.json({ error: "Type your name." }, { status: 400 });
  }
  if (!EMAIL.test(email)) {
    return Response.json({ error: "Type an email we can reply to." }, { status: 400 });
  }
  if (!(SHOP_KINDS as readonly string[]).includes(shopKind)) {
    return Response.json({ error: "Pick the kind of shop." }, { status: 400 });
  }
  if (body.consent !== true) {
    return Response.json(
      { error: "Tick the box so we can keep these details for the design." },
      { status: 400 },
    );
  }

  const rawAssets = Array.isArray(body.assets) ? body.assets : [];
  if (rawAssets.length > 4) {
    return Response.json({ error: "Send one logo and up to three photos." }, { status: 400 });
  }

  const assets: DesignRequestAsset[] = [];
  try {
    for (const item of rawAssets) assets.push(parseAsset(item));
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "A picture could not be read." },
      { status: 400 },
    );
  }

  const logos = assets.filter((asset) => asset.kind === "logo");
  const photos = assets.filter((asset) => asset.kind === "photo");
  if (logos.length > 1) {
    return Response.json({ error: "Send one logo only." }, { status: 400 });
  }
  if (photos.length > 3) {
    return Response.json({ error: "Send up to three photos." }, { status: 400 });
  }
  const totalBytes = assets.reduce((sum, asset) => sum + Math.ceil((asset.data.length * 3) / 4), 0);
  if (totalBytes > MAX_TOTAL_BYTES) {
    return Response.json({ error: "The pictures are too large together. Send fewer." }, { status: 400 });
  }

  const created = await createDesignRequest({
    shopName,
    contactName,
    email,
    shopKind,
    instagram,
    reward,
    notes,
    assets,
  });

  return Response.json({
    ok: true,
    id: created.id,
    reference: `D-${created.id.toUpperCase()}`,
  });
}
