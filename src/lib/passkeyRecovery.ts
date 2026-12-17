import { decodeBase64 } from "@metacensus/library-api";
import { candidateKeys, encodePublicKey, keyId } from "@metacensus/library-api/signing";

import { apiClient } from "@/lib/apiClient";
import { held, passkeyCeremony, PasskeyError, storePasskey } from "@/lib/passkey";
import { assertionOf } from "@/lib/passkeySigner";

/**
 * The keyId of the key the signed-in account signed up with, as the server
 * holds it. Every account is created by a signed sign-up, so `/self` always
 * carries `userSignature`.
 */
export const accountKeyId = async (): Promise<string | undefined> =>
  (await apiClient.getSelfSigned({})).userSignature?.keyId;

/**
 * Logs in with whichever passkey the browser offers, this device's or a
 * phone's over its QR code, and stores the key that signed the login as the
 * session's: of the keys the assertion's signature recovers, the one `/self`
 * says the account signed up with. A login by any other key the account holds
 * ends at once, since nothing here could sign with it.
 */
export async function logInWithPasskey(): Promise<void> {
  const { challenge } = await apiClient.createLoginChallenge({});
  const credential = await passkeyCeremony(() =>
    navigator.credentials.get({
      publicKey: { challenge: decodeBase64(challenge, true), userVerification: "required" },
    })
  );
  const assertion = assertionOf(credential.response as AuthenticatorAssertionResponse);
  const candidates = await candidateKeys(assertion);
  await apiClient.login({ assertion });

  const account = await accountKeyId();
  const ids = await Promise.all(candidates.map(keyId));
  const key = candidates.find((_, i) => ids[i] === account);
  if (!key) {
    await apiClient.logout().catch(() => {});
    throw new PasskeyError("notAccount");
  }
  await storePasskey({ credentialId: credential.rawId, publicKey: await encodePublicKey(key), ...held(credential) });
}
