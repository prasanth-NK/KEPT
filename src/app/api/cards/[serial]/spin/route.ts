import { randomInt } from "node:crypto";
import { headers } from "next/headers";
import { renderPass } from "@/lib/pass/service";
import { checkCardToken, getCard, logEvent, setSpinPrize } from "@/lib/repo";
import { baseUrlFrom } from "@/lib/request";
import { pushPassUpdate } from "@/lib/wallet/push";

export const dynamic = "force-dynamic";

/**
 * One spin per full card. The prize is picked by weight on the server, so the
 * phone cannot choose it. A second spin answers 409 until staff redeem it.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ serial: string }> },
) {
  const { serial } = await params;
  const card = await getCard(serial);
  const token = request.headers.get("x-card-token") ?? new URL(request.url).searchParams.get("token");
  if (!card || card.card_type !== "spin" || !checkCardToken(card, token)) {
    return Response.json({ error: "Card not found." }, { status: 404 });
  }

  const needed = Math.max(1, card.content.stampsNeeded);
  if ((card.content.stamps ?? 0) < needed) {
    return Response.json({ error: "The card is not full yet." }, { status: 409 });
  }
  if (card.content.spinPrize) {
    return Response.json({ error: "This card already has a prize.", prize: card.content.spinPrize }, { status: 409 });
  }

  const prizes = (card.content.spinPrizes ?? []).filter(
    (prize) => prize && prize.label && Number.isInteger(prize.weight) && prize.weight > 0,
  );
  if (prizes.length === 0) {
    return Response.json({ error: "This shop has no prizes set." }, { status: 409 });
  }

  const total = prizes.reduce((sum, prize) => sum + prize.weight, 0);
  let roll = randomInt(1, total + 1);
  let prize = prizes[prizes.length - 1].label;
  for (const option of prizes) {
    roll -= option.weight;
    if (roll <= 0) {
      prize = option.label;
      break;
    }
  }

  const now = Date.now();
  const updated = await setSpinPrize(card.serial, prize, now);
  if (!updated) {
    const fresh = await getCard(card.serial);
    return Response.json(
      {
        error: "This card already has a prize.",
        prize: fresh?.content.spinPrize ?? null,
      },
      { status: 409 },
    );
  }

  const baseUrl = baseUrlFrom(await headers());
  const pass = await renderPass(updated.serial, baseUrl);
  if (pass) await pushPassUpdate(updated.serial, pass.passTypeId);
  await logEvent("spin", `${updated.content.memberName} spun ${prize}`, updated.serial);

  return Response.json({ ok: true, prize });
}
