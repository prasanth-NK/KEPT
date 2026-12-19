import { randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import { decodePng } from "./png";

/**
 * The free design service. A shop sends its details and pictures, and a person
 * draws the card and replies by email. The app keeps the request and a private
 * inbox; it does not send the email itself.
 */
export type DesignRequestAsset = {
  kind: "logo" | "photo";
  mime: "image/png" | "image/jpeg";
  /** Base64 only, without the data: prefix. */
  data: string;
};

export type DesignRequest = {
  id: string;
  shopName: string;
  contactName: string;
  email: string;
  shopKind: string;
  instagram: string;
  reward: string;
  notes: string;
  status: "new" | "done";
  assets: DesignRequestAsset[];
  createdMs: number;
  doneMs: number | null;
};

export type NewDesignRequest = Omit<
  DesignRequest,
  "id" | "status" | "createdMs" | "doneMs"
>;

export const MAX_ASSET_BYTES = 1_200_000;
export const MAX_TOTAL_BYTES = 3_500_000;
export const LOGO_SIZE = 660;
export const DESIGN_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;

/**
 * The inbox link holds a secret. In production it must be set. Outside
 * production a known dev key works, so the check can open the page.
 */
export const DEV_INBOX_KEY = "dev-inbox-key";

export function inboxKey(): string | null {
  const configured = process.env.DESIGN_INBOX_KEY?.trim();
  if (configured) return configured;
  return process.env.NODE_ENV === "production" ? null : DEV_INBOX_KEY;
}

export function inboxKeyMatches(candidate: string | null | undefined): boolean {
  const expected = inboxKey();
  if (!expected || !candidate) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

/** Read one picture from the browser, and refuse anything that is not safe. */
export function parseAsset(value: unknown): DesignRequestAsset {
  if (!value || typeof value !== "object") throw new Error("A picture is missing.");
  const input = value as { kind?: unknown; data?: unknown };
  const kind = input.kind === "logo" || input.kind === "photo" ? input.kind : null;
  if (!kind) throw new Error("A picture has no kind.");
  if (typeof input.data !== "string") throw new Error("A picture has no data.");

  const match = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(input.data);
  if (!match) throw new Error("Pictures must be a PNG or a JPEG.");
  const mime = match[1] as "image/png" | "image/jpeg";
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length > MAX_ASSET_BYTES) {
    throw new Error("One picture is too large. Use a smaller one.");
  }

  if (mime === "image/png") {
    if (!PNG_SIGNATURE.every((byte, index) => bytes[index] === byte)) {
      throw new Error("That PNG is damaged.");
    }
  } else if (!(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)) {
    throw new Error("That JPEG is damaged.");
  }

  if (kind === "logo") {
    if (mime !== "image/png") throw new Error("The logo must be a PNG.");
    try {
      const image = decodePng(bytes);
      if (image.width !== LOGO_SIZE || image.height !== LOGO_SIZE) {
        throw new Error("size");
      }
    } catch {
      throw new Error(`The logo must be a ${LOGO_SIZE} by ${LOGO_SIZE} PNG.`);
    }
  }

  return { kind, mime, data: match[2] };
}

export async function createDesignRequest(input: NewDesignRequest): Promise<DesignRequest> {
  const pg = await db();
  const id = randomBytes(6).toString("hex");
  const now = Date.now();
  await pg.query(
    `insert into design_requests
       (id, shop_name, contact_name, email, shop_kind, instagram, reward, notes, status, assets, created_ms)
     values ($1, $2, $3, $4, $5, $6, $7, $8, 'new', $9::jsonb, $10)`,
    [
      id,
      input.shopName,
      input.contactName,
      input.email,
      input.shopKind,
      input.instagram || null,
      input.reward || null,
      input.notes || null,
      JSON.stringify(input.assets),
      now,
    ],
  );
  return {
    id,
    ...input,
    status: "new",
    createdMs: now,
    doneMs: null,
  };
}

type RequestRow = {
  id: string;
  shop_name: string;
  contact_name: string;
  email: string;
  shop_kind: string;
  instagram: string | null;
  reward: string | null;
  notes: string | null;
  status: "new" | "done";
  assets: DesignRequestAsset[];
  created_ms: number;
  done_ms: number | null;
};

function toRequest(row: RequestRow): DesignRequest {
  return {
    id: row.id,
    shopName: row.shop_name,
    contactName: row.contact_name,
    email: row.email,
    shopKind: row.shop_kind,
    instagram: row.instagram ?? "",
    reward: row.reward ?? "",
    notes: row.notes ?? "",
    status: row.status,
    assets: Array.isArray(row.assets) ? row.assets : [],
    createdMs: row.created_ms,
    doneMs: row.done_ms,
  };
}

export async function getDesignRequest(id: string): Promise<DesignRequest | null> {
  const pg = await db();
  const res = await pg.query<RequestRow>("select * from design_requests where id = $1", [id]);
  return res.rows[0] ? toRequest(res.rows[0]) : null;
}

export async function listDesignRequests(limit = 100): Promise<DesignRequest[]> {
  const pg = await db();
  const res = await pg.query<RequestRow>(
    "select * from design_requests order by created_ms desc limit $1",
    [limit],
  );
  return res.rows.map(toRequest);
}

export async function markDesignRequestDone(id: string): Promise<boolean> {
  const pg = await db();
  const res = await pg.query<{ id: string }>(
    "update design_requests set status = 'done', done_ms = $2 where id = $1 returning id",
    [id, Date.now()],
  );
  return Boolean(res.rows[0]);
}

/**
 * The privacy page promises 90 days after the last contact. The inbox runs
 * this on open, and the message timer runs it once a day. Deleting the row
 * also deletes the pictures stored in it.
 */
export async function cleanupDesignRequests(now = Date.now()): Promise<number> {
  const pg = await db();
  const cutoff = now - DESIGN_RETENTION_MS;
  const res = await pg.query<{ id: string }>(
    "delete from design_requests where coalesce(done_ms, created_ms) < $1 returning id",
    [cutoff],
  );
  return res.rows.length;
}
