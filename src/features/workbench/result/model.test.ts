import { AnalysisCaution_Kind, Analysis_Status } from "@metacensus/library-api";
import { describe, expect, it } from "vitest";
import { FixtureBuilder } from "../fake/fixtures";
import { findingsOf, formatValue, modelOf, notPoolableOnly, reading, tabsOf, valueLine, valuesOf } from "./model";
import { TWO_ESTIMATES_PLAN } from "../fake/fixtures";

const [complete, failed, running, notPoolable, two, aside] = new FixtureBuilder()
  .spec("s")
  .analysis("a1", "s", "Complete")
  .analysis("a2", "s", "Failed")
  .analysis("a3", "s", "Running")
  .analysis("a4", "s", "NotPoolable")
  .analysis("a5", "s", "TwoEstimates")
  .analysis("a6", "s", "SetAside")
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

  it("name the model in words from the pooling step's method and tau_squared, else its call", () => {
    const step = (...params: [string, string][]) => [{ step: "s1", call: "pool", params: params.map(([name, value]) => ({ name, value })), why: "" }];
    expect(modelOf(step(["method", "random_effects"]), "s1")).toBe("Random effects");
    expect(modelOf(step(["method", "random_effects"], ["tau_squared", "reml"]), "s1")).toBe("Random effects (REML)");
    expect(modelOf(step(["method", "random_effects"], ["tau_squared", "dersimonian_laird"]), "s1")).toBe("Random effects (DerSimonian-Laird)");
    expect(modelOf(step(["method", "fixed_effect"]), "s1")).toBe("Fixed effect");
    expect(modelOf(step(["method", "a_new_method"]), "s1")).toBe("a_new_method");
    expect(modelOf(step(), "s1")).toBe("pool");
    expect(modelOf([], "s1")).toBeUndefined();
  });

  it("keep every pooled estimate in order, each with the heterogeneity its step's pool parameter names", () => {
    const { estimates, pooled, heterogeneity } = findingsOf(two!.findings, TWO_ESTIMATES_PLAN);
    expect(estimates.map((e) => [e.pooled.step, e.heterogeneity?.step])).toEqual([
      ["s1", "s2"],
      ["s3", "s4"],
    ]);
    expect([pooled?.step, heterogeneity?.step]).toEqual(["s1", "s2"]);
    expect(findingsOf(two!.findings).estimates.map((e) => e.heterogeneity?.step)).toEqual([undefined, undefined]);
    expect(findingsOf(complete!.findings).estimates.map((e) => e.heterogeneity?.step)).toEqual(["s1"]);
  });

  it("make a tab of each estimate's own, named by its step, where there are several", () => {
    const labels = tabsOf(findingsOf(two!.findings, TWO_ESTIMATES_PLAN)).map((t) => t.label);
    expect(labels).toEqual(["Forest · s1", "Forest · s3", "Heterogeneity · s1", "Heterogeneity · s3", "Leave one out", "Data · s1", "Data · s3"]);
  });

  it("keep the estimate beside a not-poolable finding, with its tabs", () => {
    const findings = findingsOf(aside!.findings);
    expect(notPoolableOnly(findings)).toBe(false);
    expect(notPoolableOnly(findingsOf(notPoolable!.findings))).toBe(true);
    expect(tabsOf(findings).map((t) => t.label)).toEqual(["Forest", "Heterogeneity", "Leave one out", "Data"]);
    expect(valueLine(aside!)).toBe("OR 1.80 (1.30–2.40)");
  });

  it("read on a tab as the pooled estimate, or the state", () => {
    expect([complete, failed, running, notPoolable].map((a) => valueLine(a!))).toEqual(["OR 1.80 (1.30–2.40)", "Failed", "Running", "Not poolable"]);
    expect(valueLine(two!)).toBe("OR 1.80 (1.30–2.40) +1 more");
    expect(valueLine({ ...complete!, status: Analysis_Status.Complete, findings: [] })).toBe("Complete");
  });
});
