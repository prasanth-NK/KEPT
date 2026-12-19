import { randomUUID } from "node:crypto";
import { brand } from "./brand";
import { db } from "./db";

export type EmailKind = "verify" | "reset" | "invite" | "other";

/** The fake-provider override is local-only; production always uses Resend. */
export function emailEndpoint(): string {
  const testEndpoint =
    process.env.NODE_ENV === "production" ? "" : process.env.RESEND_API_URL?.trim();
  return testEndpoint || "https://api.resend.com/emails";
}

export type OutboxRow = {
  id: string;
  to_email: string;
  subject: string;
  text: string;
  kind: string;
  created_ms: number;
  sent_ms: number | null;
  error: string | null;
};

/** A live reset or verify token must not sit in the database. */
function redactTokens(text: string): string {
  return text.replace(/([?&]token=)[^\s&]+/gi, "$1[redacted]");
}

/**
 * Every message is written to the outbox first. With RESEND_API_KEY and
 * EMAIL_FROM set it is sent from the shop's own domain; without them it stays
 * queued, so local work and tests need no account.
 */
export async function sendEmail(input: {
  to: string;
  subject: string;
  text: string;
  kind: EmailKind;
}): Promise<void> {
  const pg = await db();
  const id = randomUUID();
  const now = Date.now();

  // In production the outbox is only a record. Keep the link out of it, so a
  // database read cannot recover a password reset or verification token.
  const storedText = process.env.NODE_ENV === "production" ? redactTokens(input.text) : input.text;
  await pg.query(
    `insert into email_outbox (id, to_email, subject, text, kind, created_ms)
     values ($1, $2, $3, $4, $5, $6)`,
    [id, input.to.trim().toLowerCase(), input.subject, storedText, input.kind, now],
  );

  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!key || !from) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`[email] queued for ${input.to}: ${input.subject}\n${input.text}`);
    }
    return;
  }

  try {
    const response = await fetch(emailEndpoint(), {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ from, to: input.to, subject: input.subject, text: input.text }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 500);
      await pg.query("update email_outbox set error = $2 where id = $1", [id, detail]);
      return;
    }

    await pg.query("update email_outbox set sent_ms = $2 where id = $1", [id, Date.now()]);
  } catch (error) {
    const detail = error instanceof Error ? error.message.slice(0, 500) : "Email send failed.";
    await pg.query("update email_outbox set error = $2 where id = $1", [id, detail]);
  }
}

export async function listOutbox(limit = 50): Promise<OutboxRow[]> {
  const pg = await db();
  const res = await pg.query<OutboxRow>(
    "select * from email_outbox order by created_ms desc limit $1",
    [Math.max(1, Math.min(100, limit))],
  );
  return res.rows;
}

export function verificationMessage(baseUrl: string, token: string) {
  return {
    subject: `Verify your email for ${brand.name}`,
    text: [
      "Hi,",
      "",
      `Confirm this email address for ${brand.displayName}. The link works once and expires in 24 hours:`,
      `${baseUrl}/staff/verify?token=${encodeURIComponent(token)}`,
      "",
      "If you did not create a shop, ignore this message.",
      "",
      brand.name,
    ].join("\n"),
  };
}

export function passwordResetMessage(baseUrl: string, token: string) {
  return {
    subject: `Reset your password for ${brand.name}`,
    text: [
      "Hi,",
      "",
      "Someone asked to reset the password for this login. The link works once and expires in 30 minutes:",
      `${baseUrl}/staff/reset?token=${encodeURIComponent(token)}`,
      "",
      "If this was not you, ignore the message. Your password has not changed.",
      "",
      brand.name,
    ].join("\n"),
  };
}

export function inviteMessage(input: {
  baseUrl: string;
  token: string;
  shopName: string;
  role: string;
}) {
  return {
    subject: `You are invited to ${input.shopName} on ${brand.name}`,
    text: [
      "Hi,",
      "",
      `You have been invited to join ${input.shopName} on ${brand.displayName} as ${input.role}.`,
      "Open this link to set your name and password. It works once and expires in 7 days:",
      `${input.baseUrl}/staff/invite?token=${encodeURIComponent(input.token)}`,
      "",
      "If you were not expecting this, ignore the message.",
      "",
      brand.name,
    ].join("\n"),
  };
}
