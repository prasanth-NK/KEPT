/**
 * Send a server error to a chat webhook when ERROR_WEBHOOK_URL is set.
 *
 * Slack incoming webhooks read `text`; Discord webhooks read `content`. Sending
 * both costs nothing and makes the same URL work in either place. A failure
 * here must never hide the original error, so every path is best-effort.
 */
function redact(value: string): string {
  return value
    .replace(/(\/card\/)[^/\s]+\/[^/\s]+/g, "$1[serial]/[redacted]")
    .replace(/([?&]token=)[^&\s]+/g, "$1[redacted]")
    .replace(/\b[a-f0-9]{32,}\b/gi, "[redacted]");
}

export async function reportError(
  error: unknown,
  context: Record<string, unknown> = {},
): Promise<void> {
  const url = process.env.ERROR_WEBHOOK_URL?.trim();
  if (!url) return;

  const message = redact(
    error instanceof Error ? `${error.name}: ${error.message}` : String(error),
  );
  const where = redact(
    typeof context.path === "string" && context.path
      ? `${context.method ?? "GET"} ${context.path}`
      : "server",
  );
  const line = `Kept error · ${where} · ${message}`.slice(0, 1800);
  const safeContext = Object.fromEntries(
    Object.entries(context).map(([key, value]) => [
      key,
      typeof value === "string" ? redact(value) : value,
    ]),
  );

  try {
    await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        text: line,
        content: line,
        context: {
          ...safeContext,
          stack: redact(error instanceof Error ? error.stack?.slice(0, 1200) ?? "" : ""),
        },
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // The error is already in the server log. Never throw from the reporter.
  }
}
