import { randomBytes } from "node:crypto";

/** 32 random bytes. Long enough that guessing a review link is pointless. */
export function newToken(): string {
  return randomBytes(32).toString("hex");
}
