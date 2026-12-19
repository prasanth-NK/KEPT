import { renderPass } from "@/lib/pass/service";
import { addBonusStamp, getCard, logEvent, markScratchReveal } from "@/lib/repo";
import { baseUrlFrom } from "@/lib/request";
import { pushPassUpdate } from "@/lib/wallet/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ serial: string }> },
) {
  const { serial } = await params;
  const token = new URL(request.url).searchParams.get("token")?.trim() ?? "";
  const card = await getCard(serial);
  if (!card || !card.code_token || card.code_token !== token) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  const now = Date.now();
  const claimed = await markScratchReveal(card.serial, now);
  if (!claimed) {
    return Response.json({ ok: true, alreadyRevealed: true, bonusGranted: false });
  }

  let bonusGranted = false;
  let updated = card;
  const total = Math.max(1, card.content.stampsNeeded);

  if (
    (card.card_type === "stamps" || card.card_type === "spin") &&
    card.content.stamps < total
  ) {
    const gifted = await addBonusStamp(
      card.serial,
      "Scratch bonus unlocked! +1 stamp on us.",
      now,
    );
    if (gifted) {
      updated = gifted;
      bonusGranted = true;
      const pass = await renderPass(updated.serial, baseUrlFrom(request.headers));
      if (pass) await pushPassUpdate(updated.serial, pass.passTypeId);
      await logEvent(
        "scratch",
        `Scratch milestone granted +1 bonus stamp (${updated.content.stamps}/${total})`,
        updated.serial,
      );
    }
  }

  return Response.json({
    ok: true,
    revealedMs: now,
    bonusGranted,
    stamps: updated.content.stamps,
    stampsNeeded: updated.content.stampsNeeded,
  });
}
