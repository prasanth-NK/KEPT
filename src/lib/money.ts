/**
 * The one money formatter. Amounts are stored as whole minor units (pence,
 * still named ...Cents in code and in the database) and shown in pounds
 * sterling with UK formatting, such as £6.50 or £1,234.50.
 */
const pounds = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
const wholePounds = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function money(cents: number): string {
  const safe = Math.max(0, Math.round(cents));
  return pounds.format(safe / 100);
}

/** Whole pounds without pence, such as £19. Falls back to pence when needed. */
export function moneyWhole(cents: number): string {
  const safe = Math.max(0, Math.round(cents));
  return safe % 100 === 0 ? wholePounds.format(safe / 100) : money(safe);
}
