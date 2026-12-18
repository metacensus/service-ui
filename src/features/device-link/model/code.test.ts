import { describe, expect, it } from "vitest";

import { approveLink, codeFromHash, deviceLabel, formatCode, normaliseCode } from "./code";

describe("codes", () => {
  it("reads a typed code without case, dashes or spaces", () => {
    expect(normaliseCode(" bcdf-ghjk ")).toBe("BCDFGHJK");
  });

  it("shows a code in two groups of four, as far as it is typed", () => {
    expect(formatCode("bcdfghjk")).toBe("BCDF-GHJK");
    expect(formatCode("BCD")).toBe("BCD");
  });

  it("puts the code in the hash of the approver's page", () => {
    expect(approveLink("https://app.metacensus.org", "BCDF-GHJK")).toBe("https://app.metacensus.org/device/approve#BCDFGHJK");
    expect(codeFromHash("#BCDFGHJK")).toBe("BCDFGHJK");
    expect(codeFromHash("")).toBe("");
  });
});

describe("deviceLabel", () => {
  it.each([
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130.0 Safari/537.36", "Chrome on macOS"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15", "Safari on macOS"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0 Safari/537.36 Edg/130.0", "Edge on Windows"],
    ["Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0", "Firefox on Linux"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1", "Safari on iOS"],
    ["", "A browser"],
  ])("names %#", (agent, label) => {
    expect(deviceLabel(agent)).toBe(label);
  });
});
