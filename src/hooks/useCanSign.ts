import { apiClient } from "@/lib/apiClient";
import { getPasskey, passkeyKeyId } from "@/lib/passkey";
import queryClient from "@/lib/queryClient";
import { queryOptions, useQuery } from "@tanstack/react-query";

/**
 * Whether this device holds the passkey the signed-in account signed up with.
 * Sign-up and log-in clear the cache, so it never outlives the passkey or the account it read.
 */
export const canSignQuery = queryOptions({
  queryKey: ["can-sign"],
  queryFn: async (): Promise<boolean> => {
    const [passkey, self] = await Promise.all([getPasskey(), apiClient.getSelfSigned({})]);
    return passkey !== undefined && (await passkeyKeyId(passkey)) === self.userSignature?.keyId;
  },
  staleTime: Infinity,
});

/**
 * False only once the reads say this device can't sign for the account. While
 * they load, or when they fail, it is true: the signer still refuses a device
 * with no passkey, and the API a signature by another account's. It reads the
 * app's one client, so a write control needs no provider above it.
 */
export const useCanSign = (): boolean => useQuery(canSignQuery, queryClient).data ?? true;
