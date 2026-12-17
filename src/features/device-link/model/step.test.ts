import { ApiError, DeviceLink_State, type DeviceLink } from "@metacensus/library-api";
import { describe, expect, it } from "vitest";

import { joinStep } from "./step";

const at = (state: DeviceLink_State): DeviceLink =>
  ({ id: "link:1", publicKey: "", credentialId: "", deviceLabel: "", code: "", state });
const gone = new ApiError("GET", "/device-link/link:1", 404, "");

describe("joinStep", () => {
  it.each([
    ["no link yet", undefined, false, "start"],
    ["a Pending link", at(DeviceLink_State.Pending), false, "show"],
    ["a Claimed link not yet proved", at(DeviceLink_State.Claimed), false, "ask"],
    ["a Claimed link this device proved", at(DeviceLink_State.Claimed), true, "wait"],
    ["a Proven link", at(DeviceLink_State.Proven), true, "wait"],
    ["an Approved link", at(DeviceLink_State.Approved), true, "signIn"],
    ["a link gone before it was proved", gone, false, "expired"],
    ["a link gone after it was proved", gone, true, "signIn"],
    ["a read that failed another way", new ApiError("GET", "/x", 500, ""), true, "wait"],
  ] as const)("is %s", (_, read, proved, step) => {
    expect(joinStep(read, proved)).toBe(step);
  });
});
