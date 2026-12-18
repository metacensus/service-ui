import { queryOptions } from "@tanstack/react-query";
import { redirect } from "@tanstack/react-router";

import { apiClient } from "@/lib/apiClient";
import queryClient from "@/lib/queryClient";
import { RETURN_PARAM } from "@/lib/returnPath";
import { routes } from "@/lib/routes";

/**
 * The keys the account holds besides the one it signed up with, which `ListKeys`
 * does not list: an empty list is an account with one key.
 */
export const keysQuery = queryOptions({
  queryKey: ["keys"],
  queryFn: () => apiClient.listKeys({}),
});

/** The redirect to the step, carrying `href`, which the step returns to. */
const toStep = (href: string) => redirect({ to: routes.app.secondKey, search: { [RETURN_PARAM]: href } });

/**
 * The authenticated layout's gate: an account with no listed key reaches only
 * the second-key step, and one with a key leaves it. The list is read once and
 * cached, and read again after enrolment. A read that fails sends the account
 * to the step too, which shows the error with a retry.
 */
export async function gateKeys(pathname: string, href: string = pathname): Promise<void> {
  const onStep = pathname === routes.app.secondKey;
  let holdsSecond: boolean;
  try {
    holdsSecond = (await queryClient.ensureQueryData(keysQuery)).length > 0;
  } catch {
    if (onStep) return;
    throw toStep(href);
  }
  if (!holdsSecond && !onStep) throw toStep(href);
  if (holdsSecond && onStep) throw redirect({ to: routes.app.dashboard });
}
