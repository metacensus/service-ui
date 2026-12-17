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
import { logInWithPasskey } from "./passkeyRecovery";

const ORIGIN = "http://localhost:5173";
const CHALLENGE = Buffer.alloc(32, 9).toString("base64url");
const rawId = new Uint8Array([7, 8, 9]).buffer;

const get = vi.fn<CredentialsContainer["get"]>();
const fetchMock = vi.fn<typeof fetch>();

const bytes = (base64url: string) => new Uint8Array(Buffer.from(base64url, "base64url")).buffer;

const holding =
  (keys: CryptoKeyPair, attachment: AuthenticatorAttachment = "platform"): CredentialsContainer["get"] =>
  async (options) => {
    const assertion = await assert(
      keys.privateKey,
      options?.publicKey?.challenge as Uint8Array<ArrayBuffer>,
      await authenticatorData("localhost", FLAG_UP | FLAG_UV),
      { type: TYPE_GET, origin: ORIGIN }
    );
    return {
      rawId,
      authenticatorAttachment: attachment,
      response: {
        authenticatorData: bytes(assertion.authenticatorData),
        clientDataJSON: bytes(assertion.clientDataJson),
        signature: bytes(assertion.signature),
      },
    } as unknown as PublicKeyCredential;
  };

/** The API: a challenge, then `login` answered as given, and `/self` naming `kid` as the sign-up key. */
const serving = (kid: string, login = () => new Response(JSON.stringify({ token: "t", expiresIn: 900, refreshToken: "" }))) =>
  fetchMock.mockImplementation(async (input) => {
    const path = String(input);
    if (path.endsWith("/login-challenge")) return new Response(JSON.stringify({ challenge: CHALLENGE }));
    if (path.endsWith("/login")) return login();
    if (path.endsWith("/self")) return new Response(JSON.stringify({ id: "u", userSignature: { keyId: kid } }));
    return new Response("{}");
  });

const called = (path: string) => fetchMock.mock.calls.filter(([input]) => String(input).endsWith(path));

const rejection = () =>
  logInWithPasskey().then(
    () => undefined,
    (error: unknown) => error
  );

beforeEach(() => {
  store.clear();
  get.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("navigator", { credentials: { get } });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("logInWithPasskey", () => {
  it("asks for any passkey, verified, over the API's challenge, and logs in with its assertion", async () => {
    const keys = await generateKeyPair();
    get.mockImplementation(holding(keys));
    serving(await keyId(keys.publicKey));

    await logInWithPasskey();

    const options = get.mock.calls[0][0]?.publicKey;
    expect(options).not.toHaveProperty("allowCredentials");
    expect(options?.userVerification).toBe("required");
    expect(Buffer.from(options?.challenge as Uint8Array).toString("base64url")).toBe(CHALLENGE);
    const [login] = called("/login");
    expect(JSON.parse(String(login[1]?.body))).toEqual({
      assertion: {
        authenticatorData: expect.any(String),
        clientDataJson: expect.any(String),
        signature: expect.any(String),
      },
    });
  });

  it.each(Array.from({ length: 8 }, (_, i) => i))(
    "stores the account's key, recovered from the login assertion alone (key %i)",
    async () => {
      const keys = await generateKeyPair();
      const kid = await keyId(keys.publicKey);
      get.mockImplementation(holding(keys));
      serving(kid);

      await logInWithPasskey();

      const stored = await getPasskey();
      expect(stored).toStrictEqual({ credentialId: rawId, publicKey: expect.any(String) });
      expect(await passkeyKeyId(stored!)).toBe(kid);
    }
  );

  it("marks a key another device holds", async () => {
    const keys = await generateKeyPair();
    get.mockImplementation(holding(keys, "cross-platform"));
    serving(await keyId(keys.publicKey));

    await logInWithPasskey();

    expect(await getPasskey()).toMatchObject({ otherDevice: true });
  });

  it("logs out a login by a key the account didn't sign up with, and stores nothing", async () => {
    const mine = await generateKeyPair();
    get.mockImplementation(holding(await generateKeyPair()));
    serving(await keyId(mine.publicKey));

    const error = await rejection();

    expect(error).toBeInstanceOf(PasskeyError);
    expect(error).toMatchObject({ reason: "notAccount" });
    expect(called("/logout")).toHaveLength(1);
    expect(store.size).toBe(0);
  });

  it("maps a cancelled sheet to cancelled, without logging in, and stores nothing", async () => {
    const cause = new DOMException("no", "NotAllowedError");
    get.mockRejectedValue(cause);
    serving("any");

    await expect(rejection()).resolves.toMatchObject({ reason: "cancelled", cause });
    expect(called("/login")).toHaveLength(0);
    expect(store.size).toBe(0);
  });

  it("stores nothing when the API refuses the login", async () => {
    const keys = await generateKeyPair();
    get.mockImplementation(holding(keys));
    serving(await keyId(keys.publicKey), () => new Response("unauthenticated", { status: 401 }));

    await expect(rejection()).resolves.toMatchObject({ status: 401 });
    expect(store.size).toBe(0);
  });
});
