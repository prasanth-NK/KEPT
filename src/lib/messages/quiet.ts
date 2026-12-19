/**
 * Quiet hours are set in the shop's timezone. A message that lands inside the
 * window waits for the first minute after it ends.
 */
export const TIMEZONES = [
  "UTC",
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Australia/Sydney",
];

export function isQuietHour(hour: number, start: number, end: number): boolean {
  if (start === end) return false;
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}

export function shopHour(ms: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ms));
  return Number(parts.find((part) => part.type === "hour")?.value ?? 0);
}

/** `ms` itself when it is allowed, else the first whole minute outside quiet hours. */
export function nextAllowedTime(ms: number, start: number, end: number, timeZone: string): number {
  if (!isQuietHour(shopHour(ms, timeZone), start, end)) return ms;

  let cursor = Math.ceil(ms / 60_000) * 60_000;
  for (let i = 0; i < 60 * 48; i += 1) {
    if (!isQuietHour(shopHour(cursor, timeZone), start, end)) return cursor;
    cursor += 60_000;
  }
  return cursor;
}

export function shopDate(ms: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ms));

  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
  };
}

function offsetMinutes(timeZone: string, ms: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ms));

  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return (asUtc - ms) / 60_000;
}

/** Turn a shop-local wall time into a UTC timestamp. Two passes cover DST. */
export function zonedTimeToUtc(
  local: { year: number; month: number; day: number; hour: number; minute: number },
  timeZone: string,
): number {
  const guess = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute);
  let ms = guess - offsetMinutes(timeZone, guess) * 60_000;
  ms = guess - offsetMinutes(timeZone, ms) * 60_000;
  return ms;
}

export function formatInZone(ms: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(ms));
}
