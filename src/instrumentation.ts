import { reportError } from "./lib/report-error";

/**
 * Next calls this once for every server error: a page render, a route handler
 * or a server action. It sends the error to ERROR_WEBHOOK_URL when set and
 * otherwise only writes the normal server log.
 */
export async function onRequestError(
  error: unknown,
  request: { path: string; method: string },
  context: { routerKind: string; routePath: string; routeType: string },
): Promise<void> {
  await reportError(error, {
    path: request.path,
    method: request.method,
    route: context.routePath,
    router: context.routerKind,
    type: context.routeType,
  });
}
