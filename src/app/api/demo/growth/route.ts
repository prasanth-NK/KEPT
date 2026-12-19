import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Dev only: read the Phase 5 rows while testing. */
export async function GET() {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "not_available" }, { status: 404 });
  }

  const pg = await db();
  // The demo card stays first even when the test database has many newer
  // cards. The growth and dashboard checks read it from this list.
  const cards = await pg.query(
    `select serial, member_code, content->>'memberName' as name,
            (content->>'stamps')::int as stamps, (content->>'stampsNeeded')::int as needed,
            visits, last_stamp_ms, referral_code, code_token, join_source
       from cards order by (serial = 'marlow-demo') desc, updated_ms desc limit 100`,
  );
  const reviews = await pg.query(
    "select id, card_serial, rating, comment, created_ms from reviews order by created_ms desc limit 10",
  );
  const invites = await pg.query(
    `select i.id, i.card_serial, i.token, i.created_ms, i.expires_ms, i.used_ms,
            r.rating, r.google_clicked_ms
       from review_invites i
       left join reviews r on r.invite_id = i.id
      order by i.created_ms desc limit 10`,
  );
  const referrals = await pg.query("select * from referrals order by created_ms desc limit 10");
  const offers = await pg.query("select * from offers order by created_ms desc limit 10");
  const claims = await pg.query("select * from offer_claims order by used_ms desc limit 10");

  return Response.json({
    now: Date.now(),
    cards: cards.rows,
    reviews: reviews.rows,
    invites: invites.rows,
    referrals: referrals.rows,
    offers: offers.rows,
    claims: claims.rows,
  });
}
