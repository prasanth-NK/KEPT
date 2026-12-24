/**
 * Prepaid cards for the UK trial. They are off unless the server sets
 * KEPT_PREPAID_ENABLED=1. While off, no new prepaid shop can be made, no new
 * customer can join a prepaid shop and no top-up is taken. Existing prepaid
 * cards keep their balance and can still be charged.
 *
 * Server only: read it in server components and pass it down as a prop.
 */
export const PREPAID_OFF_MESSAGE = "Prepaid cards aren't available yet.";

export function prepaidEnabled(): boolean {
  return process.env.KEPT_PREPAID_ENABLED?.trim() === "1";
}
