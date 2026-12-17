import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/lib/apiClient";
import { type Passkey, PasskeyError, registerPasskey } from "@/lib/passkey";
import { signWith } from "@/lib/passkeySigner";
import queryClient from "@/lib/queryClient";
import { enrolSecondKey, gateKeys, keysQuery, secondKeyNotice } from "./page";

vi.mock("@/lib/passkey", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/passkey")>()),
  registerPasskey: vi.fn(),
}));
vi.mock("@/lib/passkeySigner", () => ({ passkeySigner: vi.fn(), signWith: vi.fn() }));

const self = { id: "user:1", name: "Ada", email: "ada@example.com", country: "GB" };
const created: Passkey = { credentialId: new Uint8Array([1, 2, 3]).buffer, publicKey: "new-public-key", otherDevice: true };
const possession = { keyId: "new-key", time: "2026-01-01T00:00:00Z" };
const sign = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  queryClient.clear();
  vi.mocked(registerPasskey).mockResolvedValue(created);
  sign.mockResolvedValue({ interpretation: {}, signature: possession });
  vi.mocked(signWith).mockReturnValue(sign);
});

const keys = (items: number) => Array.from({ length: items }, (_, i) => ({ id: `key:${i}` }));
const listing = (items: number) => vi.spyOn(apiClient, "listKeys").mockResolvedValue(keys(items) as never);

describe("gateKeys", () => {
  it("sends an account with no listed key from any page to the step", async () => {
    listing(0);
    await expect(gateKeys("/topics")).rejects.toMatchObject({ options: { to: "/second-key" } });
  });

  it("lets the step show to an account with no listed key", async () => {
    listing(0);
    await expect(gateKeys("/second-key")).resolves.toBeUndefined();
  });

  it("sends an account with a listed key from the step to the dashboard, and lets other pages show", async () => {
    listing(1);
    await expect(gateKeys("/second-key")).rejects.toMatchObject({ options: { to: "/dashboard" } });
    await expect(gateKeys("/topics")).resolves.toBeUndefined();
  });

  it("reads the keys once across navigations", async () => {
    const list = listing(1);
    await gateKeys("/topics");
    await gateKeys("/contributors");
    expect(list).toHaveBeenCalledOnce();
  });
});

describe("enrolSecondKey", () => {
  const stages: string[] = [];
  beforeEach(() => {
    stages.length = 0;
    vi.spyOn(apiClient, "createKey").mockResolvedValue({} as never);
  });

  it("creates the key on another device, has it sign possession, and has this device sign CreateKey", async () => {
    const list = listing(0);
    await gateKeys("/topics").catch(() => {});
    vi.mocked(apiClient.createKey).mockImplementation(async () => {
      list.mockResolvedValue(keys(1) as never);
      return {} as never;
    });

    await enrolSecondKey({}, self, (stage) => stages.push(stage));

    expect(registerPasskey).toHaveBeenCalledWith({ name: "Ada", email: "ada@example.com" }, "cross-platform");
    const content = { publicKey: "new-public-key", credentialId: "AQID", userId: "user:1" };
    expect(signWith).toHaveBeenCalledWith(created);
    expect(sign).toHaveBeenCalledWith(content, "metacensus.v1.Key");
    expect(apiClient.createKey).toHaveBeenCalledWith({ content, possession });
    expect(stages).toEqual(["create", "possession", "confirm"]);
    await expect(gateKeys("/second-key")).rejects.toMatchObject({ options: { to: "/dashboard" } });
  });

  it("keeps the new passkey for a retry after a prompt fails, and never stores it", async () => {
    const cancelled = new PasskeyError("cancelled");
    sign.mockRejectedValueOnce(cancelled);
    const pending = {};

    await expect(enrolSecondKey(pending, self, () => {})).rejects.toBe(cancelled);
    await enrolSecondKey(pending, self, () => {});

    expect(registerPasskey).toHaveBeenCalledOnce();
    expect(apiClient.createKey).toHaveBeenCalledOnce();
  });
});

describe("secondKeyNotice", () => {
  it("names the reason a passkey prompt failed and the device it was asking", () => {
    expect(secondKeyNotice(new PasskeyError("cancelled"), "possession")).toContain("didn't finish");
    expect(secondKeyNotice(new PasskeyError("cancelled"), "possession")).toContain("phone or security key");
    expect(secondKeyNotice(new PasskeyError("failed"), "confirm")).toContain("this device");
  });

  it("says the account could not take the key when the API refuses it", () => {
    expect(secondKeyNotice(new Error("nope"), "confirm")).toContain("couldn't add");
  });
});
