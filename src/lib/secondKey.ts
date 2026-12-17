import { queryOptions } from "@tanstack/react-query";
import { redirect } from "@tanstack/react-router";

import { apiClient } from "@/lib/apiClient";
import queryClient from "@/lib/queryClient";
import { routes } from "@/lib/routes";

/**
 * The keys the account holds besides the one it signed up with, which `ListKeys`
 * does not list: an empty list is an account with one key.
 */
export const keysQuery = queryOptions({
  queryKey: ["keys"],
  queryFn: () => apiClient.listKeys({}),
});

/**
 * The authenticated layout's gate: an account with no listed key reaches only
 * the second-key step, and one with a key leaves it. The list is read once and
 * cached, and read again after enrolment. A read that fails sends the account
 * to the step too, which shows the error with a retry.
 */
export async function gateKeys(pathname: string): Promise<void> {
  const onStep = pathname === routes.app.secondKey;
  let holdsSecond: boolean;
  try {
    holdsSecond = (await queryClient.ensureQueryData(keysQuery)).length > 0;
  } catch {
    if (onStep) return;
    throw redirect({ to: routes.app.secondKey });
  }
  if (!holdsSecond && !onStep) throw redirect({ to: routes.app.secondKey });
  if (holdsSecond && onStep) throw redirect({ to: routes.app.dashboard });
}
