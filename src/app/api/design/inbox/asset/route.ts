import { getDesignRequest, inboxKeyMatches } from "@/lib/design-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** One picture from a design request. Private: the inbox key must match. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  if (!inboxKeyMatches(url.searchParams.get("key"))) {
    return new Response(null, { status: 404 });
  }

  const id = url.searchParams.get("id") ?? "";
  const index = Number(url.searchParams.get("index") ?? "-1");
  if (!id || !Number.isInteger(index) || index < 0) {
    return new Response(null, { status: 404 });
  }

  const found = await getDesignRequest(id);
  const asset = found?.assets[index];
  if (!asset) return new Response(null, { status: 404 });

  const bytes = Buffer.from(asset.data, "base64");
  const extension = asset.mime === "image/png" ? "png" : "jpg";

  return new Response(new Uint8Array(bytes), {
    headers: {
      "content-type": asset.mime,
      "content-length": String(bytes.length),
      "cache-control": "private, no-store",
      "referrer-policy": "no-referrer",
      "content-disposition": `inline; filename="${asset.kind}-${id}.${extension}"`,
      "x-content-type-options": "nosniff",
    },
  });
}
