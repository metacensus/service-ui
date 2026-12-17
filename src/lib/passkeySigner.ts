import { encodeBase64, type Signer } from "@metacensus/library-api";
import {
  interpretation,
  userChallenge,
} from "@metacensus/library-api/signing";

import { getPasskey, type Passkey, passkeyCeremony, PasskeyError, passkeyKeyId } from "@/lib/passkey";

/** A passkey's assertion as the contract carries it. */
export const assertionOf = (response: AuthenticatorAssertionResponse) => ({
  authenticatorData: encodeBase64(new Uint8Array(response.authenticatorData), true),
  clientDataJson: encodeBase64(new Uint8Array(response.clientDataJSON), true),
  signature: encodeBase64(new Uint8Array(response.signature), true),
});

/** Signs with this device's stored passkey. */
export const passkeySigner: Signer = async (content, contentType) => {
  const passkey = await getPasskey();
  if (!passkey) throw new PasskeyError("unset");
  return signWith(passkey)(content, contentType);
};

/**
 * The signing rule (#63): one assertion per verified write, nothing batched.
 * Every signed write, the Client's and the protocol's, calls its signer once
 * for the one record it writes, and each call runs its own passkey ceremony
 * over that record's digest, so no write is sent unsigned and no assertion
 * covers two. `passkeySigningRule.test.ts` holds it for every signed write.
 */
export const signWith = (passkey: Passkey): Signer => async (content, contentType) => {
  const interp = interpretation(contentType);
  const kid = await passkeyKeyId(passkey);
  // Whole seconds: the server re-emits `time` through protojson, which drops a
  // `.000` and breaks the digest (metacensus/library-api#109).
  const time = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const challenge = await userChallenge(content, interp, kid, time);

  const credential = await passkeyCeremony(() =>
    navigator.credentials.get({
      publicKey: {
        challenge,
        // Asked only of this device's authenticator, so another device's, a security key plugged in, cannot answer for it with a refusal.
        allowCredentials: [
          { type: "public-key", id: passkey.credentialId, ...(!passkey.otherDevice && { transports: ["internal"] }) },
        ],
        userVerification: "required",
      },
    })
  );
  const response = credential.response as AuthenticatorAssertionResponse;

  return {
    interpretation: interp,
    publicKey: passkey.publicKey,
    signature: {
      keyId: kid,
      time,
      assertion: assertionOf(response),
    },
  };
};
