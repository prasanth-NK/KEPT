import { NextResponse, type NextRequest } from "next/server";
import { clientIpFrom, take } from "@/lib/rate-limit";

/**
 * Rate limits for the public write paths. Only a POST counts, so a page can be
 * read as often as a visitor likes.
 *
 * An API call gets a JSON 429 with Retry-After. A form gets a redirect back to
 * its page with ?slow=1, and the page shows a plain note. The limit is per
 * address and per path, so one busy shop does not block another.
 */
const MINUTE = 60_000;
const TEN_MINUTES = 10 * MINUTE;

type Rule = {
  match: (path: string) => boolean;
  key: string;
  max: number;
  windowMs: number;
};

const RULES: Rule[] = [
  { match: (path) => path.startsWith("/api/demo/"), key: "demo", max: 120, windowMs: MINUTE },
  { match: (path) => path === "/api/v1/log", key: "device-log", max: 60, windowMs: MINUTE },
  { match: (path) => path === "/api/counter/design", key: "design", max: 60, windowMs: TEN_MINUTES },
  { match: (path) => path === "/api/design/inbox", key: "design-inbox", max: 40, windowMs: TEN_MINUTES },
  {
    match: (path) => /^\/api\/cards\/[^/]+\/spin$/.test(path),
    key: "card-spin",
    max: 30,
    windowMs: TEN_MINUTES,
  },
  {
    match: (path) => path === "/api/staff/login" || path === "/staff/login",
    key: "login",
    max: 40,
    windowMs: TEN_MINUTES,
  },
  { match: (path) => path === "/staff/forgot", key: "forgot", max: 20, windowMs: TEN_MINUTES },
  { match: (path) => path === "/signup", key: "signup", max: 20, windowMs: TEN_MINUTES },
  {
    match: (path) => path === "/api/design" || path === "/design",
    key: "design-request",
    max: 20,
    windowMs: TEN_MINUTES,
  },
  { match: (path) => path.startsWith("/join/"), key: "join", max: 60, windowMs: TEN_MINUTES },
];

function sameOriginAllowed(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;

  let originHost = "";
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }

  const allowed = new Set<string>();
  const host = request.headers.get("host")?.trim().toLowerCase();
  if (host) allowed.add(host);
  const forwardedHost = request.headers.get("x-forwarded-host")?.trim().toLowerCase();
  if (forwardedHost) allowed.add(forwardedHost);
  const configured = process.env.PUBLIC_BASE_URL?.trim();
  if (configured) {
    try {
      allowed.add(new URL(configured).host.toLowerCase());
    } catch {
      // Ignore malformed env URL.
    }
  }
  return allowed.has(originHost);
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (request.method === "GET" && /^\/api\/cards\/[^/]+\/code$/.test(pathname)) {
    const ip = clientIpFrom(request.headers);
    const verdict = await take(`card-code:${ip}`, 120, MINUTE);
    if (!verdict.ok) {
      return NextResponse.json(
        { error: `Too many requests. Try again in ${verdict.retryAfter} seconds.` },
        { status: 429, headers: { "retry-after": String(verdict.retryAfter) } },
      );
    }
    return NextResponse.next();
  }

  if (request.method !== "POST") return NextResponse.next();

  if (
    (pathname.startsWith("/api/counter/") || /^\/api\/cards\/[^/]+\/spin$/.test(pathname)) &&
    !sameOriginAllowed(request)
  ) {
    return NextResponse.json({ error: "forbidden_origin" }, { status: 403 });
  }

  const rule = RULES.find((candidate) => candidate.match(pathname));
  if (!rule) return NextResponse.next();

  const ip = clientIpFrom(request.headers);
  const verdict = await take(`${rule.key}:${ip}:${pathname}`, rule.max, rule.windowMs);
  if (verdict.ok) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: `Too many requests. Try again in ${verdict.retryAfter} seconds.` },
      { status: 429, headers: { "retry-after": String(verdict.retryAfter) } },
    );
  }

  const url = request.nextUrl.clone();
  url.searchParams.set("slow", "1");
  return NextResponse.redirect(url, 303);
}

export const config = {
  runtime: "nodejs",
  matcher: [
    "/api/demo/:path*",
    "/api/v1/log",
    "/api/counter/:path*",
    "/api/cards/:path*",
    "/api/design",
    "/api/design/inbox",
    "/api/staff/login",
    "/design",
    "/signup",
    "/join/:path*",
    "/staff/login",
    "/staff/forgot",
  ],
};
