import { defaultStringifySearch, redirect } from "@tanstack/react-router";

import { routes } from "@/lib/routes";
import { LOGIN_PATH } from "@/lib/session";

/** The search param that carries where to go after logging in. */
export const RETURN_PARAM = "redirect";

/**
 * Where to go after logging in: `raw` when it is an app path (path, search and
 * hash), else the dashboard. An app path starts with one `/`, holds no
 * backslash, and holds no control character or space, which a browser strips
 * or treats as a separator, so `/\t/host` cannot become `//host`.
 */
export function returnPath(raw: unknown): string {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//")) return routes.app.dashboard;
  if (/[\\\u0000- \u007f]/.test(raw)) return routes.app.dashboard;
  return raw;
}

/** A route's search holding where to go after the step it opens, when the search names a string. */
export const returnSearch = (search: Record<string, unknown>): Partial<Record<typeof RETURN_PARAM, string>> =>
  typeof search[RETURN_PARAM] === "string" ? { [RETURN_PARAM]: search[RETURN_PARAM] } : {};

/** The redirect to log-in from `href`, a path with its search and hash, which log-in returns to. */
export const toLogIn = (href: string) => redirect({ to: LOGIN_PATH, search: { [RETURN_PARAM]: href } });

/** Log-in's URL returning to `href`, for a navigation outside the router, serialized as the router serializes `toLogIn`'s. */
export const logInHref = (href: string): string => LOGIN_PATH + defaultStringifySearch({ [RETURN_PARAM]: href });
