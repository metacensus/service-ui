import { AnalysisCaution_Kind, Analysis_Status } from "@metacensus/library-api";
import { describe, expect, it } from "vitest";
import { FixtureBuilder } from "../fake/fixtures";
import { findingsOf, formatValue, modelOf, reading, tabsOf, valueLine, valuesOf } from "./model";

const [complete, failed, running, notPoolable] = new FixtureBuilder()
  .spec("s")
  .analysis("a1", "s", "Complete")
  .analysis("a2", "s", "Failed")
  .analysis("a3", "s", "Running")
  .analysis("a4", "s", "NotPoolable")
  .build().analyses;

describe("a result's values", () => {
  it("are written to two places, two figures under 0.01, and whole numbers as printed", () => {
    expect(["1.8", "0.003", "12", "0", "-0.25", ""].map(formatValue)).toEqual(["1.80", "0.0030", "12", "0", "-0.25", ""]);
  });

  it("resolve the narrative's references through the receipt, a dash for one it lacks", () => {
    const values = valuesOf(complete!);
    expect(reading("OR {s1/estimate} ({s1/ci95_lower} to {s1/ci95_upper}), {s9/none}", values)).toBe("OR 1.80 (1.30 to 2.40), —");
  });
});

describe("a result's findings", () => {
  it("make a tab each: Forest, Heterogeneity, each table by its title, and Data", () => {
    const findings = findingsOf(complete!.findings);
    expect(tabsOf(findings).map((t) => t.label)).toEqual(["Forest", "Heterogeneity", "Leave one out", "Data"]);
    expect(findings.cautions).toEqual([AnalysisCaution_Kind.FewerThanFiveStudies, AnalysisCaution_Kind.HeterogeneityUnreliable]);
  });

  it("make no tab when the studies are not poolable", () => {
    expect(tabsOf(findingsOf(notPoolable!.findings))).toEqual([]);
  });

  it("name the model as the pooling step's parameter is written, else its call", () => {
    expect(modelOf([{ step: "s1", call: "pool", params: [{ name: "model", value: "random_effects" }], why: "" }], "s1")).toBe("random_effects");
    expect(modelOf([{ step: "s1", call: "pool", params: [], why: "" }], "s1")).toBe("pool");
    expect(modelOf([], "s1")).toBeUndefined();
  });

  it("read on a tab as the pooled estimate, or the state", () => {
    expect([complete, failed, running, notPoolable].map((a) => valueLine(a!))).toEqual(["OR 1.80 (1.30–2.40)", "Failed", "Running", "Not poolable"]);
    expect(valueLine({ ...complete!, status: Analysis_Status.Complete, findings: [] })).toBe("Complete");
  });
});
