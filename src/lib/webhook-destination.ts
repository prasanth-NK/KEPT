import { lookup as dnsLookup } from "node:dns/promises";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";
import { isLoopbackAddress, isPublicAddress } from "./webhook-address";

/**
 * Rules for where a shop webhook may be sent.
 *
 * A destination must be https (plain http to this machine is allowed only in
 * local development with an explicit opt-in), carry no credentials, and its
 * host must resolve only to public internet addresses. The delivery connects
 * to the address that was checked, so the answer cannot change in between.
 */

/** Whole delivery budget, from the DNS lookup to the end of the response. */
export const WEBHOOK_TIMEOUT_MS = 5000;
/** Largest response body read from a webhook receiver. */
export const WEBHOOK_MAX_RESPONSE_BYTES = 64 * 1024;
const MAX_URL_LENGTH = 300;

export type ResolvedAddress = { address: string; family: number };
export type Resolver = (hostname: string) => Promise<ResolvedAddress[]>;

export const systemResolver: Resolver = async (hostname) =>
  dnsLookup(hostname, { all: true, verbatim: true });

export type DestinationFailure = { ok: false; reason: string };
export type CheckedDestination = {
  ok: true;
  url: URL;
  /** The address the connection must use. */
  address: ResolvedAddress;
  /** True when the local development exception allowed a loopback target. */
  localDevelopment: boolean;
};

export const REASONS = {
  invalid: "Webhook URL is not valid.",
  notHttps: "Webhook URL must start with https://.",
  credentials: "Webhook URL must not contain a username or password.",
  notPublic: "Webhook URL must point to a public internet address.",
  unresolved: "Webhook host could not be found.",
  timeout: "Webhook endpoint did not respond in time.",
  redirect: "Webhook endpoint redirected. Redirects are not followed; use the final URL.",
  tooLarge: "Webhook endpoint sent a response that is too large.",
  unreachable: "Webhook endpoint could not be reached.",
} as const;

/**
 * Local development only: allow plain http to this machine when
 * KEPT_WEBHOOK_ALLOW_LOCAL=1 is set and NODE_ENV is not production.
 * A production build never allows it, whatever the variable says.
 */
export function localWebhookTargetsAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV !== "production" && env.KEPT_WEBHOOK_ALLOW_LOCAL === "1";
}

function stripBrackets(hostname: string): string {
  return hostname.startsWith("[") && hostname.endsWith("]") ? hostname.slice(1, -1) : hostname;
}

type SyntaxResult =
  | { ok: true; url: URL; localDevelopment: boolean }
  | DestinationFailure;

/** Check the URL text only: scheme, credentials, length and literal addresses. */
export function checkWebhookUrlSyntax(raw: string): SyntaxResult {
  const value = raw.trim();
  if (!value || value.length > MAX_URL_LENGTH) return { ok: false, reason: REASONS.invalid };
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, reason: REASONS.invalid };
  }
  if (url.username || url.password) return { ok: false, reason: REASONS.credentials };

  const host = stripBrackets(url.hostname).toLowerCase().replace(/\.+$/, "");
  const isLocalName = host === "localhost" || host.endsWith(".localhost");
  const isMdnsName = host.endsWith(".local");
  const allowLocal = localWebhookTargetsAllowed();

  if (isMdnsName) return { ok: false, reason: REASONS.notPublic };

  if (url.protocol === "http:") {
    // Plain http exists only for the local development exception. Whether the
    // target is really this machine is decided after DNS, below.
    if (!allowLocal) return { ok: false, reason: REASONS.notHttps };
    if (isIP(host) !== 0 && !isLoopbackAddress(host)) return { ok: false, reason: REASONS.notPublic };
    return { ok: true, url, localDevelopment: true };
  }
  if (url.protocol !== "https:") return { ok: false, reason: REASONS.notHttps };
  if (!allowLocal && isLocalName) return { ok: false, reason: REASONS.notPublic };
  // The URL parser has already turned unusual IPv4 forms (decimal, hex, octal,
  // short forms) into dotted quads, so a literal address can be judged here.
  if (isIP(host) !== 0 && !isPublicAddress(host) && !(allowLocal && isLoopbackAddress(host))) {
    return { ok: false, reason: REASONS.notPublic };
  }
  return { ok: true, url, localDevelopment: allowLocal };
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), Math.max(ms, 0));
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/**
 * Check the URL and resolve its host. Every resolved address must be public
 * (or loopback under the local development exception).
 */
export async function checkWebhookDestination(
  raw: string,
  options: { resolver?: Resolver; timeoutMs?: number } = {},
): Promise<CheckedDestination | DestinationFailure> {
  const syntax = checkWebhookUrlSyntax(raw);
  if (!syntax.ok) return syntax;
  const { url, localDevelopment } = syntax;
  const host = stripBrackets(url.hostname);

  let addresses: ResolvedAddress[];
  if (isIP(host) !== 0) {
    addresses = [{ address: host, family: isIP(host) }];
  } else {
    try {
      addresses = await withTimeout(
        (options.resolver ?? systemResolver)(host.replace(/\.+$/, "")),
        options.timeoutMs ?? WEBHOOK_TIMEOUT_MS,
      );
    } catch (err) {
      const timedOut = err instanceof Error && err.message === "timeout";
      return { ok: false, reason: timedOut ? REASONS.timeout : REASONS.unresolved };
    }
  }
  if (!addresses.length) return { ok: false, reason: REASONS.unresolved };

  const acceptable = (a: ResolvedAddress) =>
    isPublicAddress(a.address) || (localDevelopment && isLoopbackAddress(a.address));
  // Under the exception, plain http may only reach this machine.
  const httpToLocal =
    url.protocol !== "http:" || (localDevelopment && addresses.every((a) => isLoopbackAddress(a.address)));
  if (!addresses.every(acceptable) || !httpToLocal) return { ok: false, reason: REASONS.notPublic };

  return { ok: true, url, address: addresses[0], localDevelopment };
}

export type PostResult = {
  statusCode: number | null;
  ok: boolean;
  error: string | null;
};

/**
 * POST to a checked destination, connecting to the checked address while
 * keeping the URL's host name for the Host header and the TLS certificate
 * check. Redirects are not followed. Bounded by deadlineMs and a body limit.
 */
export function postToCheckedDestination(
  destination: CheckedDestination,
  headers: Record<string, string>,
  body: string,
  deadlineAt: number,
): Promise<PostResult> {
  return new Promise<PostResult>((resolve) => {
    const { url, address } = destination;
    const secure = url.protocol === "https:";
    const hostName = stripBrackets(url.hostname);
    const pinned = address.address;

    let settled = false;
    const finish = (result: PostResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };

    const request = (secure ? httpsRequest : httpRequest)(
      {
        protocol: url.protocol,
        host: pinned,
        family: address.family === 6 ? 6 : 4,
        port: url.port ? Number(url.port) : secure ? 443 : 80,
        method: "POST",
        path: url.pathname + url.search,
        headers: { ...headers, host: url.host, "content-length": String(Buffer.byteLength(body)) },
        ...(secure && isIP(hostName) === 0 ? { servername: hostName } : {}),
        // Never reuse a pooled socket that was opened for another check.
        agent: false,
      },
      (response) => {
        const status = response.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          response.destroy();
          finish({ statusCode: status, ok: false, error: REASONS.redirect });
          return;
        }
        let size = 0;
        response.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > WEBHOOK_MAX_RESPONSE_BYTES) {
            response.destroy();
            finish({ statusCode: status, ok: false, error: REASONS.tooLarge });
          }
        });
        response.on("end", () => {
          const ok = status >= 200 && status < 300;
          finish({ statusCode: status, ok, error: ok ? null : `HTTP ${status}` });
        });
        response.on("error", () => finish({ statusCode: status, ok: false, error: REASONS.unreachable }));
      },
    );

    const timer = setTimeout(() => {
      request.destroy();
      finish({ statusCode: null, ok: false, error: REASONS.timeout });
    }, Math.max(deadlineAt - Date.now(), 0));

    request.on("error", () => finish({ statusCode: null, ok: false, error: REASONS.unreachable }));
    request.end(body);
  });
}
