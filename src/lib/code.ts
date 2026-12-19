import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * The counter code. It is a short number that changes every 20 seconds.
 *
 * Both the member page and the counter run on this server, so there is no
 * clock skew to absorb. A code is accepted for the current window and the one
 * before it, to cover the second where the member's screen still shows the old
 * number. The card remembers the last step it used, so one code stamps once.
 */
export const CODE_WINDOW_MS = 20_000;

export function codeStep(now = Date.now()): number {
  return Math.floor(now / CODE_WINDOW_MS);
}

export function msLeftInWindow(now = Date.now()): number {
  return CODE_WINDOW_MS - (now % CODE_WINDOW_MS);
}

/** Six digits from an HMAC, so the code cannot be guessed from a card code. */
export function codeFor(secret: string, serial: string, step: number): string {
  const mac = createHmac("sha256", secret).update(`${serial}:${step}`).digest();
  return String(mac.readUInt32BE(0) % 1_000_000).padStart(6, "0");
}

export function newCodeSecret(): string {
  return randomBytes(32).toString("hex");
}

export function newCodeToken(): string {
  return randomBytes(24).toString("hex");
}

export type CodeCheck =
  | { ok: true; step: number }
  | { ok: false; reason: "invalid" | "used" };

export function checkCode(input: {
  secret: string;
  serial: string;
  code: string;
  lastStep: number;
  now?: number;
}): CodeCheck {
  const digits = input.code.replace(/\D/g, "");
  if (digits.length !== 6) return { ok: false, reason: "invalid" };

  const step = codeStep(input.now ?? Date.now());

  for (const candidate of [step, step - 1]) {
    if (candidate < 0) continue;
    const expected = codeFor(input.secret, input.serial, candidate);
    const a = Buffer.from(expected);
    const b = Buffer.from(digits);
    if (a.length === b.length && timingSafeEqual(a, b)) {
      if (candidate <= input.lastStep) return { ok: false, reason: "used" };
      return { ok: true, step: candidate };
    }
  }

  return { ok: false, reason: "invalid" };
}
