import { sendEmail, verificationMessage } from "@/lib/email";
import { baseUrlFrom } from "@/lib/request";
import { ensureSeed } from "@/lib/seed";
import { findStaffByEmail } from "@/lib/shops";
import { createShopWithOwner } from "@/lib/signup";
import { createStaffToken } from "@/lib/staff-tokens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Dev only: make a shop through the same function as the signup form. The
 * signup check uses this so it can run again and again without a browser.
 */
export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "not_available" }, { status: 404 });
  }

  let body: {
    shopName?: unknown;
    ownerName?: unknown;
    email?: unknown;
    password?: unknown;
    kind?: unknown;
    reward?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  await ensureSeed();

  const result = await createShopWithOwner({
    shopName: String(body.shopName ?? ""),
    ownerName: String(body.ownerName ?? ""),
    email: String(body.email ?? ""),
    password: String(body.password ?? ""),
    kind: String(body.kind ?? ""),
    reward: String(body.reward ?? ""),
  });

  if (!result.ok) return Response.json(result, { status: 422 });

  // Match the real signup: the owner gets a verification link. Tests read it
  // from the dev outbox, and the page works without it.
  try {
    const owner = await findStaffByEmail(String(body.email ?? "").trim().toLowerCase());
    if (owner) {
      const { raw } = await createStaffToken({
        shopId: owner.shop_id,
        staffId: owner.id,
        email: owner.email,
        kind: "verify",
      });
      const message = verificationMessage(baseUrlFrom(request.headers), raw);
      await sendEmail({ to: owner.email, ...message, kind: "verify" });
    }
  } catch (error) {
    console.error("Demo signup email failed:", error);
  }

  return Response.json(
    {
      ok: true,
      slug: result.shop.slug,
      name: result.shop.name,
      kind: result.shop.card_type,
      joinPath: `/join/${result.shop.slug}`,
    },
    { status: 201 },
  );
}
