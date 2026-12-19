import { createHash, randomBytes, randomUUID } from "node:crypto";
import { db } from "./db";

export type StaffTokenKind = "verify" | "reset" | "invite";

export type StaffTokenRow = {
  id: string;
  shop_id: string;
  staff_id: string | null;
  email: string;
  kind: StaffTokenKind;
  token_hash: string;
  name: string | null;
  role: string;
  created_ms: number;
  expires_ms: number;
  used_ms: number | null;
  shop_name?: string;
};

export type PendingInvite = {
  id: string;
  email: string;
  role: string;
  created_ms: number;
  expires_ms: number;
};

const TTL_MS: Record<StaffTokenKind, number> = {
  verify: 24 * 60 * 60 * 1000,
  reset: 30 * 60 * 1000,
  invite: 7 * 24 * 60 * 60 * 1000,
};

function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

/**
 * Only the hash is stored. The raw token exists in the email link and nowhere
 * else in the database.
 */
export async function createStaffToken(input: {
  shopId: string;
  staffId?: string | null;
  email: string;
  kind: StaffTokenKind;
  role?: string;
  ttlMs?: number;
}): Promise<{ raw: string; expiresMs: number }> {
  const raw = randomBytes(32).toString("hex");
  const id = randomUUID();
  const now = Date.now();
  const expiresMs = now + (input.ttlMs ?? TTL_MS[input.kind]);
  const pg = await db();

  // A new link retires the old one for the same person and purpose.
  await pg.query(
    `update staff_tokens
        set used_ms = $4
      where shop_id = $1 and lower(email) = lower($2) and kind = $3 and used_ms is null`,
    [input.shopId, input.email, input.kind, now],
  );

  await pg.query(
    `insert into staff_tokens
       (id, shop_id, staff_id, email, kind, token_hash, role, created_ms, expires_ms)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      id,
      input.shopId,
      input.staffId ?? null,
      input.email.trim().toLowerCase(),
      input.kind,
      hashToken(raw),
      input.role ?? "staff",
      now,
      expiresMs,
    ],
  );

  return { raw, expiresMs };
}

/** Read a live token without using it. Used to show an invite before accept. */
export async function peekStaffToken(raw: string, kind: StaffTokenKind): Promise<StaffTokenRow | null> {
  if (!/^[a-f0-9]{64}$/.test(raw)) return null;
  const pg = await db();
  const res = await pg.query<StaffTokenRow>(
    `select t.*, s.name as shop_name
       from staff_tokens t
       join shops s on s.id = t.shop_id
      where t.token_hash = $1 and t.kind = $2 and t.used_ms is null and t.expires_ms > $3`,
    [hashToken(raw), kind, Date.now()],
  );
  return res.rows[0] ?? null;
}

/** Use a live token. The update and the read share one transaction. */
export async function consumeStaffToken(raw: string, kind: StaffTokenKind): Promise<StaffTokenRow | null> {
  if (!/^[a-f0-9]{64}$/.test(raw)) return null;
  const pg = await db();
  return pg.transaction(async (tx) => {
    const found = await tx.query<StaffTokenRow>(
      `select * from staff_tokens
        where token_hash = $1 and kind = $2 and used_ms is null and expires_ms > $3
        for update`,
      [hashToken(raw), kind, Date.now()],
    );
    const row = found.rows[0];
    if (!row) return null;
    await tx.query("update staff_tokens set used_ms = $2 where id = $1", [row.id, Date.now()]);
    return row;
  });
}

export async function markStaffVerified(staffId: string): Promise<void> {
  const pg = await db();
  await pg.query(
    "update staff set email_verified_ms = coalesce(email_verified_ms, $2) where id = $1",
    [staffId, Date.now()],
  );
}

export async function isEmailVerified(staffId: string): Promise<boolean> {
  const pg = await db();
  const res = await pg.query<{ email_verified_ms: number | null }>(
    "select email_verified_ms from staff where id = $1",
    [staffId],
  );
  return Boolean(res.rows[0]?.email_verified_ms);
}

/** Only the seeded demo logins skip verification; every new .test signup does not. */
const DEMO_EMAILS = new Set([
  "maya@marlow.test",
  "maya+coupon@marlow.test",
  "maya+points@marlow.test",
  "maya+spin@marlow.test",
  "maya+levels@marlow.test",
  "maya+prepaid@marlow.test",
  "maya+membership@marlow.test",
  "maya+pack@marlow.test",
]);

export function isDemoEmail(email: string): boolean {
  return DEMO_EMAILS.has(email.toLowerCase());
}

export async function needsVerification(staff: { id: string; email: string }): Promise<boolean> {
  if (isDemoEmail(staff.email)) return false;
  return !(await isEmailVerified(staff.id));
}

export async function pendingInvites(shopId: string): Promise<PendingInvite[]> {
  const pg = await db();
  const res = await pg.query<PendingInvite>(
    `select id, email, role, created_ms, expires_ms
       from staff_tokens
      where shop_id = $1 and kind = 'invite' and used_ms is null and expires_ms > $2
      order by created_ms desc`,
    [shopId, Date.now()],
  );
  return res.rows;
}
