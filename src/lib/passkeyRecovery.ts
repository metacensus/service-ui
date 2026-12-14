import { encodeBase64 } from "@metacensus/library-api";
import { encodePublicKey, keyId, participantPolicy, verifyAssertion } from "@metacensus/library-api/signing";

import { apiClient } from "@/lib/apiClient";
import { passkeyCeremony, PasskeyError, storePasskey } from "@/lib/passkey";

/**
 * The keyId of the key the signed-in account signed up with, as the server
 * holds it. Every account is created by a signed sign-up, so `/self` always
 * carries `userSignature`.
 */
export const accountKeyId = async (): Promise<string | undefined> =>
  (await apiClient.getSelfSigned({})).userSignature?.keyId;

// P-256 (SEC 2, secp256r1): a = -3.
const p = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn;
const n = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
const b = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604bn;
const G: Point = [
  0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296n,
  0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5n,
];

/** An affine point; null is the point at infinity. */
type Point = readonly [bigint, bigint] | null;

const mod = (a: bigint, m: bigint) => ((a % m) + m) % m;

function pow(base: bigint, exp: bigint, m: bigint): bigint {
  let result = 1n;
  for (base = mod(base, m); exp > 0n; exp >>= 1n, base = (base * base) % m)
    if (exp & 1n) result = (result * base) % m;
  return result;
}

// Fermat: both moduli are prime.
const inverse = (a: bigint, m: bigint) => pow(a, m - 2n, m);

function add(P: Point, Q: Point): Point {
  if (!P) return Q;
  if (!Q) return P;
  const [x1, y1] = P;
  const [x2, y2] = Q;
  if (x1 === x2 && mod(y1 + y2, p) === 0n) return null;
  const slope =
    x1 === x2
      ? mod((3n * x1 * x1 - 3n) * inverse(2n * y1, p), p)
      : mod((y2 - y1) * inverse(x2 - x1, p), p);
  const x3 = mod(slope * slope - x1 - x2, p);
  return [x3, mod(slope * (x1 - x3) - y1, p)];
}

function multiply(k: bigint, P: Point): Point {
  let result: Point = null;
  for (let addend = P; k > 0n; k >>= 1n, addend = add(addend, addend))
    if (k & 1n) result = add(result, addend);
  return result;
}

const integer = (bytes: Uint8Array) =>
  bytes.reduce((acc, byte) => (acc << 8n) | BigInt(byte), 0n);

const bytes32 = (value: bigint) =>
  Uint8Array.from({ length: 32 }, (_, i) => Number((value >> BigInt(8 * (31 - i))) & 0xffn));

/** r and s of a DER ECDSA signature, as WebAuthn's ES256 carries it. */
function derSignature(der: Uint8Array): [bigint, bigint] | undefined {
  if (der[0] !== 0x30 || der[2] !== 0x02) return undefined;
  const rEnd = 4 + der[3];
  if (der[rEnd] !== 0x02) return undefined;
  return [integer(der.subarray(4, rEnd)), integer(der.subarray(rEnd + 2, rEnd + 2 + der[rEnd + 1]))];
}

/**
 * The public keys that could have made `signature` over `message`, by ECDSA
 * public-key recovery: up to four, for x in {r, r+n} and either y.
 */
async function candidateKeys(signature: Uint8Array, message: Uint8Array): Promise<CryptoKey[]> {
  const rs = derSignature(signature);
  if (!rs) return [];
  const [r, s] = rs;
  if (r <= 0n || r >= n || s <= 0n || s >= n) return [];
  const e = integer(new Uint8Array(await crypto.subtle.digest("SHA-256", message as Uint8Array<ArrayBuffer>)));
  const rInv = inverse(r, n);
  const points: Point[] = [];
  for (const x of [r, r + n]) {
    if (x >= p) continue;
    const rhs = mod(x * x * x - 3n * x + b, p);
    const y = pow(rhs, (p + 1n) / 4n, p);
    if ((y * y) % p !== rhs) continue;
    for (const R of [[x, y], [x, mod(-y, p)]] as const)
      points.push(add(multiply(mod(rInv * s, n), R), multiply(mod(-rInv * e, n), G)));
  }
  const keys = await Promise.all(
    points.map((Q) =>
      Q
        ? crypto.subtle
            .importKey(
              "raw",
              Uint8Array.of(0x04, ...bytes32(Q[0]), ...bytes32(Q[1])),
              { name: "ECDSA", namedCurve: "P-256" },
              true,
              ["verify"]
            )
            .catch(() => undefined)
        : undefined
    )
  );
  return keys.filter((key) => key !== undefined);
}

/**
 * Asks for any of this site's passkeys and, when it is the signed-in
 * account's, stores it as this device's, replacing whatever passkey the
 * browser stores, as sign-up does. The account is held only by the
 * keyId match against the server's record and WebCrypto's verify of the
 * assertion: a fault in the curve arithmetic above can fail to find the key,
 * never accept another.
 */
export async function recoverPasskey(): Promise<void> {
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const credential = await passkeyCeremony(() =>
    navigator.credentials.get({ publicKey: { challenge, userVerification: "required" } })
  );
  const response = credential.response as AuthenticatorAssertionResponse;
  const clientDataHash = new Uint8Array(await crypto.subtle.digest("SHA-256", response.clientDataJSON));
  const authData = new Uint8Array(response.authenticatorData);
  const message = new Uint8Array(authData.length + clientDataHash.length);
  message.set(authData);
  message.set(clientDataHash, authData.length);

  const [account, candidates] = await Promise.all([
    accountKeyId(),
    candidateKeys(new Uint8Array(response.signature), message),
  ]);
  const ids = await Promise.all(candidates.map(keyId));
  const key = account === undefined ? undefined : candidates[ids.indexOf(account)];
  const assertion = {
    authenticatorData: encodeBase64(new Uint8Array(response.authenticatorData), true),
    clientDataJson: encodeBase64(new Uint8Array(response.clientDataJSON), true),
    signature: encodeBase64(new Uint8Array(response.signature), true),
  };
  if (!key || !(await verifyAssertion(key, assertion, challenge, participantPolicy(location.origin))))
    throw new PasskeyError("notAccount");

  await storePasskey({ credentialId: credential.rawId, publicKey: await encodePublicKey(key) });
}
