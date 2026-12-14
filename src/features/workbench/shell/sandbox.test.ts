import { AnalysisSandbox_Kind } from "@metacensus/library-api";
import { describe, expect, it } from "vitest";
import { sampleFixture } from "../fake/fixtures";
import { sandboxInView } from "./sandbox";

const { analyses } = sampleFixture();

describe("the sandbox in view", () => {
  it("is the latest analysis's once the exploration has run, whatever the address says", () => {
    const r = analyses.filter((a) => a.analysisSpecId === "as2").map((a) => ({ ...a, sandbox: AnalysisSandbox_Kind.StatsR }));
    expect(sandboxInView(r, "as2", "python")).toBe("r");
  });

  it("is the address's until the first run, and undefined with neither", () => {
    expect(sandboxInView(analyses, "as1", "r")).toBe("r");
    expect(sandboxInView(analyses, undefined, "python")).toBe("python");
    expect(sandboxInView(analyses, "as1", undefined)).toBeUndefined();
  });
});
