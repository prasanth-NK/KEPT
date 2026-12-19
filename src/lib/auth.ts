import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { isDemoEmail } from "./staff-tokens";
import { findStaffByEmail, getShop, type Shop, type StaffMember } from "./shops";

const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

const COOKIE_NAME = "kept_session";
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_FAILED = 8;
const FAILED_WINDOW_MS = 5 * 60 * 1000;

export type StaffSession = { staff: StaffMember; shop: Shop };

/** Only the hash of a session token is stored, so a database read cannot be
 * turned into a live login. */
function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** scrypt is built into Node, so there is no native module to install. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const salt = Buffer.from(parts[1], "hex");
  const expected = Buffer.from(parts[2], "hex");
  if (salt.length === 0 || expected.length !== 64) return false;
  const key = await scrypt(password, salt, 64);
  return timingSafeEqual(key, expected);
}

// A small in-memory guard. One process, so a Map is enough for Phase 2.
const failed = new Map<string, { count: number; resetMs: number }>();

function tooMany(email: string): boolean {
  const entry = failed.get(email);
  if (!entry) return false;
  if (Date.now() > entry.resetMs) {
    failed.delete(email);
    return false;
  }
  return entry.count >= MAX_FAILED;
}

function noteFailure(email: string) {
  const now = Date.now();
  // Keep the map small even when many addresses fail once.
  if (failed.size > 10_000) {
    for (const [key, entry] of failed) {
      if (now > entry.resetMs) failed.delete(key);
    }
    if (failed.size > 10_000) {
      const oldest = failed.keys().next().value;
      if (oldest) failed.delete(oldest);
    }
  }
  const entry = failed.get(email);
  if (!entry || now > entry.resetMs) {
    failed.set(email, { count: 1, resetMs: now + FAILED_WINDOW_MS });
    return;
  }
  entry.count += 1;
}

export type SignInResult = { ok: true } | { ok: false; error: string };

export async function signInStaff(email: string, password: string): Promise<SignInResult> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) return { ok: false, error: "Enter your email and password." };
  if (tooMany(cleanEmail)) {
    return { ok: false, error: "Too many tries. Wait five minutes and try again." };
  }

  const staff = await findStaffByEmail(cleanEmail);
  const blockedDemo =
    process.env.NODE_ENV === "production" &&
    isDemoEmail(cleanEmail) &&
    !process.env.DEMO_STAFF_PASSWORD?.trim();
  if (!staff || blockedDemo) {
    // Do the same scrypt work for an unknown email, so the response time does
    // not tell an attacker which addresses have a login.
    await scrypt(password, Buffer.alloc(16), 64);
    noteFailure(cleanEmail);
    return { ok: false, error: "That email and password do not match." };
  }
  if (!(await verifyPassword(password, staff.password_hash))) {
    noteFailure(cleanEmail);
    return { ok: false, error: "That email and password do not match." };
  }

  failed.delete(cleanEmail);

  const token = randomBytes(32).toString("hex");
  const now = Date.now();
  const pg = await db();
  await pg.query(
    "insert into sessions (token, staff_id, created_ms, expires_ms) values ($1, $2, $3, $4)",
    [hashSessionToken(token), staff.id, now, now + SESSION_MS],
  );

  const jar = await cookies();
  jar.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(SESSION_MS / 1000),
  });

  return { ok: true };
}

export async function currentStaff(): Promise<StaffSession | null> {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return null;

  const pg = await db();
  const res = await pg.query<StaffMember>(
    `select st.*
       from sessions s
       join staff st on st.id = s.staff_id
      where s.token = $1 and s.expires_ms > $2`,
    [hashSessionToken(token), Date.now()],
  );
  const staff = res.rows[0];
  if (!staff) return null;

  const shop = await getShop(staff.shop_id);
  if (!shop) return null;
  return { staff, shop };
}

export async function requireStaff(): Promise<StaffSession> {
  const session = await currentStaff();
  if (!session) redirect("/staff/login");
  return session;
}

export async function signOutStaff(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  if (token) {
    const pg = await db();
    await pg.query("delete from sessions where token = $1", [hashSessionToken(token)]);
  }
  jar.delete(COOKIE_NAME);
}

export async function deleteStaffSessions(staffId: string): Promise<void> {
  const pg = await db();
  await pg.query("delete from sessions where staff_id = $1", [staffId]);
}

/** A reset proves the email, so it also marks the address verified. */
export async function setStaffPassword(staffId: string, password: string): Promise<void> {
  const hash = await hashPassword(password);
  const pg = await db();
  await pg.query(
    "update staff set password_hash = $2, email_verified_ms = coalesce(email_verified_ms, $3) where id = $1",
    [staffId, hash, Date.now()],
  );
  await deleteStaffSessions(staffId);
}
