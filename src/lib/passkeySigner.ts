import type { Signer } from "@metacensus/library-api";
import {
  interpretation,
  userChallenge,
} from "@metacensus/library-api/signing";

import { getPasskey, type Passkey, passkeyCeremony, PasskeyError, passkeyKeyId } from "@/lib/passkey";

export const base64url = (bytes: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

/** Signs with this device's stored passkey. */
export const passkeySigner: Signer = async (content, contentType) => {
  const passkey = await getPasskey();
  if (!passkey) throw new PasskeyError("unset");
  return signWith(passkey)(content, contentType);
};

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
        allowCredentials: [{ type: "public-key", id: passkey.credentialId }],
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
      assertion: {
        authenticatorData: base64url(response.authenticatorData),
        clientDataJson: base64url(response.clientDataJSON),
        signature: base64url(response.signature),
      },
    },
  };
};
