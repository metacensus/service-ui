import {
  assert,
  authenticatorData,
  FLAG_UP,
  FLAG_UV,
  generateKeyPair,
  keyId,
  TYPE_GET,
} from "@metacensus/library-api/signing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, unknown>();
vi.mock("@/lib/indexdb", () => ({
  get: vi.fn(async (key: string) => store.get(key)),
  set: vi.fn(async (key: string, val: unknown) => {
    store.set(key, val);
  }),
}));

import { getPasskey, PasskeyError, passkeyKeyId } from "./passkey";
import { recoverPasskey } from "./passkeyRecovery";

const ORIGIN = "http://localhost:5173";
const rawId = new Uint8Array([7, 8, 9]).buffer;

const get = vi.fn<CredentialsContainer["get"]>();
const fetchMock = vi.fn<typeof fetch>();

const bytes = (base64url: string) => new Uint8Array(Buffer.from(base64url, "base64url")).buffer;

const holding =
  (keys: CryptoKeyPair, origin = ORIGIN): CredentialsContainer["get"] =>
  async (options) => {
    const assertion = await assert(
      keys.privateKey,
      options?.publicKey?.challenge as Uint8Array<ArrayBuffer>,
      await authenticatorData("localhost", FLAG_UP | FLAG_UV),
      { type: TYPE_GET, origin }
    );
    return {
      rawId,
      response: {
        authenticatorData: bytes(assertion.authenticatorData),
        clientDataJSON: bytes(assertion.clientDataJson),
        signature: bytes(assertion.signature),
      },
    } as unknown as PublicKeyCredential;
  };

const signedUpWith = (kid: string) =>
  fetchMock.mockImplementation(
    async () => new Response(JSON.stringify({ id: "u", userSignature: { keyId: kid } }))
  );

const rejection = () => recoverPasskey().then(
  () => undefined,
  (error: unknown) => error
);

beforeEach(() => {
  store.clear();
  get.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("navigator", { credentials: { get } });
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("location", { origin: ORIGIN });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("recoverPasskey", () => {
  it("asks for any passkey, verified, with a fresh challenge, before anything awaits", async () => {
    const keys = await generateKeyPair();
    get.mockImplementation(holding(keys));
    signedUpWith(await keyId(keys.publicKey));

    const recovered = recoverPasskey();

    expect(get).toHaveBeenCalledOnce();
    const options = get.mock.calls[0][0]?.publicKey;
    expect(options).not.toHaveProperty("allowCredentials");
    expect(options?.userVerification).toBe("required");
    expect(options?.challenge).toHaveLength(32);
    await recovered;
  });

  it.each(Array.from({ length: 8 }, (_, i) => i))(
    "stores the account's key, recovered from the assertion alone (key %i)",
    async () => {
      const keys = await generateKeyPair();
      const kid = await keyId(keys.publicKey);
      get.mockImplementation(holding(keys));
      signedUpWith(kid);

      await recoverPasskey();

      const stored = await getPasskey();
      expect(stored?.credentialId).toBe(rawId);
      expect(await passkeyKeyId(stored!)).toBe(kid);
    }
  );

  it("refuses another account's passkey and stores nothing", async () => {
    const mine = await generateKeyPair();
    const theirs = await generateKeyPair();
    get.mockImplementation(holding(theirs));
    signedUpWith(await keyId(mine.publicKey));

    const error = await rejection();

    expect(error).toBeInstanceOf(PasskeyError);
    expect(error).toMatchObject({ reason: "notAccount" });
    expect(store.size).toBe(0);
  });

  it("refuses the account's key in an assertion for another origin and stores nothing", async () => {
    const keys = await generateKeyPair();
    get.mockImplementation(holding(keys, "https://elsewhere.example"));
    signedUpWith(await keyId(keys.publicKey));

    await expect(rejection()).resolves.toMatchObject({ reason: "notAccount" });
    expect(store.size).toBe(0);
  });

  it("maps a cancelled sheet to cancelled, without reading the account, and stores nothing", async () => {
    const cause = new DOMException("no", "NotAllowedError");
    get.mockRejectedValue(cause);

    await expect(rejection()).resolves.toMatchObject({ reason: "cancelled", cause });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(store.size).toBe(0);
  });
});
