import { canScratch, scratchGivesBonus } from "@/lib/cards/scratch";
import { db } from "@/lib/db";
import { renderPass } from "@/lib/pass/service";
import type { CardRow } from "@/lib/pass/types";
import { addBonusStampsWith, logEvent } from "@/lib/repo";
import { baseUrlFrom } from "@/lib/request";
import { pushPassUpdate } from "@/lib/wallet/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Outcome =
  | { kind: "missing" }
  | { kind: "already" }
  | { kind: "notReady" }
  | { kind: "claimed"; card: CardRow; bonusGranted: boolean };

export async function POST(
  request: Request,
  { params }: { params: Promise<{ serial: string }> },
) {
  const { serial } = await params;
  const token = new URL(request.url).searchParams.get("token")?.trim() ?? "";
  const now = Date.now();

  // The claim and the bonus stamp are one transaction on the locked card row,
  // so the rule is checked on current data and a failure leaves the bonus open.
  let outcome: Outcome;
  try {
    const pg = await db();
    outcome = await pg.transaction(async (tx): Promise<Outcome> => {
      const found = await tx.query<CardRow>("select * from cards where serial = $1 for update", [serial]);
      const card = found.rows[0];
      if (!card || !card.code_token || card.code_token !== token) return { kind: "missing" };
      if (card.scratch_revealed_ms) return { kind: "already" };
      if (!canScratch(card)) return { kind: "notReady" };

      await tx.query("update cards set scratch_revealed_ms = $2 where serial = $1", [serial, now]);

      if (scratchGivesBonus(card)) {
        const gifted = await addBonusStampsWith(
          tx,
          serial,
          1,
          "Scratch bonus unlocked! +1 stamp on us.",
          now,
        );
        if (!gifted) throw new Error("The bonus stamp was not saved.");
        return { kind: "claimed", card: gifted, bonusGranted: true };
      }

      const after = await tx.query<CardRow>("select * from cards where serial = $1", [serial]);
      return { kind: "claimed", card: after.rows[0] ?? card, bonusGranted: false };
    });
  } catch {
    await logEvent("scratch", "The scratch could not be saved", serial);
    return Response.json({ error: "not_saved" }, { status: 500 });
  }

  if (outcome.kind === "missing") {
    return Response.json({ error: "not_found" }, { status: 404 });
  }
  if (outcome.kind === "already") {
    return Response.json({ ok: true, alreadyRevealed: true, bonusGranted: false });
  }
  if (outcome.kind === "notReady") {
    return Response.json({ error: "not_ready" }, { status: 409 });
  }

  const updated = outcome.card;
  const total = Math.max(1, updated.content.stampsNeeded);
  if (outcome.bonusGranted) {
    const pass = await renderPass(updated.serial, baseUrlFrom(request.headers));
    if (pass) await pushPassUpdate(updated.serial, pass.passTypeId);
    await logEvent(
      "scratch",
      `Scratch milestone granted +1 bonus stamp (${updated.content.stamps}/${total})`,
      updated.serial,
    );
  }

  return Response.json({
    ok: true,
    revealedMs: now,
    bonusGranted: outcome.bonusGranted,
    stamps: updated.content.stamps,
    stampsNeeded: updated.content.stampsNeeded,
  });
}
