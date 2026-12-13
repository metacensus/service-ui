import { apiClient } from "@/lib/apiClient";
import { getPasskey, passkeyKeyId } from "@/lib/passkey";
import queryClient from "@/lib/queryClient";
import { ApiError } from "@metacensus/library-api";
import { queryOptions, useQuery } from "@tanstack/react-query";

/**
 * Whether this device holds the passkey the signed-in account signed up with.
 * Sign-up and log-in clear the cache, a write the API rejects reads it again,
 * and so does a return to the window, which sees another tab's sign-up.
 */
export const canSignQuery = queryOptions({
  queryKey: ["can-sign"],
  queryFn: async (): Promise<boolean> => {
    const [passkey, self] = await Promise.all([getPasskey(), apiClient.getSelfSigned({})]);
    return passkey !== undefined && (await passkeyKeyId(passkey)) === self.userSignature?.keyId;
  },
  staleTime: Infinity,
  refetchOnWindowFocus: "always",
});

/** A rejected write may be a signature by a key the account no longer matches, so read again. */
export function recheckSigning(error: unknown): void {
  if (error instanceof ApiError) void queryClient.invalidateQueries({ queryKey: canSignQuery.queryKey });
}

// The write controls' mutations all run through this client.
queryClient.getMutationCache().subscribe((event) => {
  if (event.type === "updated" && event.action.type === "error") recheckSigning(event.action.error);
});

/**
 * False only once the reads say this device can't sign for the account. While
 * they load, or when they fail, it is true: the signer still refuses a device
 * with no passkey, and the API a signature by another account's. It reads the
 * app's one client, so a write control needs no provider above it.
 */
export const useCanSign = (): boolean => useQuery(canSignQuery, queryClient).data ?? true;
