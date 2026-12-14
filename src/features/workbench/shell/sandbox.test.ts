import { AnalysisSandbox_Kind } from "@metacensus/library-api";
import { describe, expect, it } from "vitest";
import { sampleFixture } from "../fake/fixtures";
import { sandboxInView } from "./sandbox";

const { analyses } = sampleFixture();

describe("the sandbox in view", () => {
  it("is the latest analysis's once the exploration has run, while its spec names none, whatever the address says", () => {
    const r = analyses.filter((a) => a.analysisSpecId === "as2").map((a) => ({ ...a, sandbox: AnalysisSandbox_Kind.StatsR }));
    expect(sandboxInView(undefined, r, "as2", "python")).toBe("r");
  });

  it("is the spec's once it names one, whatever its analyses and the address say", () => {
    expect(sandboxInView(AnalysisSandbox_Kind.StatsR, analyses, "as2", "python")).toBe("r");
  });

  it("is the address's until the first run, and undefined with neither", () => {
    expect(sandboxInView(AnalysisSandbox_Kind.Unspecified, analyses, "as1", "r")).toBe("r");
    expect(sandboxInView(AnalysisSandbox_Kind.Unspecified, analyses, undefined, "python")).toBe("python");
    expect(sandboxInView(AnalysisSandbox_Kind.Unspecified, analyses, "as1", undefined)).toBeUndefined();
    const unnamed = analyses.map((a) => ({ ...a, sandbox: AnalysisSandbox_Kind.Unspecified }));
    expect(sandboxInView(AnalysisSandbox_Kind.Unspecified, unnamed, "as2", "r")).toBe("r");
  });
});
