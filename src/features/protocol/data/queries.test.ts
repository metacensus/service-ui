import { ApiError } from "@metacensus/library-api";
import { codedFailure } from "@/test/codedFailure";
import { describe, expect, it } from "vitest";

import { saveError, unavailable } from "./queries";

const answered = (status: number, code = "") =>
  code ? codedFailure("POST", "/topic/t1/protocol", status, code) : new ApiError("POST", "/topic/t1/protocol", status, "");

describe("a protocol route's answer", () => {
  it("of 501, or 503 coded unavailable, reads as not available yet", () => {
    expect(unavailable(answered(503, "unavailable"))).toBe(true);
    expect(unavailable(answered(503))).toBe(false);
    expect(unavailable(answered(501))).toBe(true);
    expect(unavailable(answered(500))).toBe(false);
    expect(saveError(answered(501))).toBe("Saving protocols is not available yet.");
    expect(saveError(answered(503, "unavailable"))).toBe("Saving protocols is not available yet.");
  });

  it.each([
    [409, "This topic has a protocol already."],
    [400, "Reopen it and try again."],
    [403, "Only the topic's members"],
    [500, "We couldn't save the protocol."],
  ])("of %i says why the save failed", (status, text) => {
    expect(saveError(answered(status))).toContain(text);
  });
});
