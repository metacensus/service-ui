import { ApiError } from "@metacensus/library-api";
import { encodePublicKey, generateKeyPair, keyId } from "@metacensus/library-api/signing";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PasskeyError, type Passkey } from "@/lib/passkey";
import queryClient from "@/lib/queryClient";
import { canSignQuery, recheckSigning } from "./useCanSign";

const { getPasskey } = vi.hoisted(() => ({
  getPasskey: vi.fn<() => Promise<Passkey | undefined>>(),
}));
vi.mock("@/lib/passkey", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/passkey")>()),
  getPasskey,
}));

const fetchMock = vi.fn<typeof fetch>();

async function storedKey() {
  const { publicKey } = await generateKeyPair();
  const passkey: Passkey = { credentialId: new ArrayBuffer(1), publicKey: await encodePublicKey(publicKey) };
  return { passkey, kid: await keyId(publicKey) };
}

/** `GET /self`, signed at sign-up by the key `kid` names. */
const signedUpWith = (kid: string) =>
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: "u", userSignature: { keyId: kid } })));

const canSign = () => new QueryClient().fetchQuery(canSignQuery);

beforeEach(() => {
  getPasskey.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("canSignQuery", () => {
  it("is false on a device with no stored passkey", async () => {
    getPasskey.mockResolvedValue(undefined);
    signedUpWith("account-key");

    await expect(canSign()).resolves.toBe(false);
  });

  it("is false when the stored passkey is another account's", async () => {
    const mine = await storedKey();
    const theirs = await storedKey();
    getPasskey.mockResolvedValue(theirs.passkey);
    signedUpWith(mine.kid);

    await expect(canSign()).resolves.toBe(false);
  });

  it("is true when the stored passkey is the one the account signed up with", async () => {
    const mine = await storedKey();
    getPasskey.mockResolvedValue(mine.passkey);
    signedUpWith(mine.kid);

    await expect(canSign()).resolves.toBe(true);
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/self$/);
  });
});

describe("recheckSigning", () => {
  const invalidated = () => queryClient.getQueryState(canSignQuery.queryKey)?.isInvalidated;
  const failedWrite = (error: Error) =>
    queryClient
      .getMutationCache()
      .build(queryClient, { mutationFn: () => Promise.reject(error) })
      .execute(undefined)
      .catch(() => {});

  beforeEach(() => {
    queryClient.clear();
    queryClient.setQueryData(canSignQuery.queryKey, true);
  });

  it("reads again after a write the API rejects", async () => {
    await failedWrite(new ApiError("POST", "/topic", 400, ""));
    expect(invalidated()).toBe(true);
  });

  it("leaves the read alone when the passkey prompt fails before the API is asked", async () => {
    await failedWrite(new PasskeyError("cancelled"));
    recheckSigning(new PasskeyError("failed"));
    expect(invalidated()).toBe(false);
  });
});
