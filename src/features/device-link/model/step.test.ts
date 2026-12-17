import { ApiError, DeviceLink_State, type DeviceLink } from "@metacensus/library-api";
import { describe, expect, it } from "vitest";

import { approveStep, joinStep } from "./step";

const at = (state: DeviceLink_State): DeviceLink => ({
  id: "link:1",
  publicKey: "",
  credentialId: "",
  deviceLabel: "",
  code: "",
  state,
});
const gone = new ApiError("GET", "/device-link/link:1", 404, "");
const limited = new ApiError("GET", "/device-link/link:1", 429, "");
const broken = new ApiError("GET", "/device-link/link:1", 503, "");
const { Pending, Claimed, Proven, Approved } = DeviceLink_State;

describe("joinStep", () => {
  it.each([
    ["no link yet", undefined, undefined, false, "start"],
    ["a Pending link", at(Pending), undefined, false, "show"],
    ["a Claimed link not yet proved", at(Claimed), undefined, false, "ask"],
    ["a Claimed link this device proved", at(Claimed), undefined, true, "wait"],
    ["a Proven link", at(Proven), undefined, true, "wait"],
    ["an Approved link", at(Approved), undefined, true, "signIn"],
    ["a link gone before it was proved", at(Pending), gone, false, "expired"],
    ["a Claimed link gone before it was proved", at(Claimed), gone, false, "expired"],
    ["a link gone after it was proved", at(Proven), gone, true, "expired"],
    ["a 429 while Pending", at(Pending), limited, false, "show"],
    ["a 429 while Claimed", at(Claimed), limited, false, "ask"],
    ["a 503 while Claimed and proved", at(Claimed), broken, true, "wait"],
  ] as const)("is %s", (_, link, error, proved, step) => {
    expect(joinStep(link, error, proved)).toBe(step);
  });
});

describe("approveStep", () => {
  it.each([
    ["no link found", undefined, undefined, false, "lookup"],
    ["a link not yet claimed", at(Pending), undefined, false, "claim"],
    ["a link this account claimed", at(Claimed), undefined, true, "wait"],
    ["a Proven link this account claimed", at(Proven), undefined, true, "approve"],
    ["a claimed link gone", at(Claimed), gone, true, "expired"],
    ["a claimed link read with a 429", at(Claimed), limited, true, "wait"],
  ] as const)("is %s", (_, link, error, mine, step) => {
    expect(approveStep(link, error, mine)).toBe(step);
  });
});
