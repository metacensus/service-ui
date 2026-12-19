import { AnalysisMeasure_Kind, type AnalysisStep } from "@metacensus/library-api";
import { describe, expect, it } from "vitest";
import { measureChange, mismatches, retargeted } from "./measure";

const step = (key: string, call: string, measure?: string): AnalysisStep => ({
  step: key,
  call,
  params: measure === undefined ? [] : [{ name: "measure", value: measure }],
  why: "",
});
const plan = [step("s1", "effect_sizes", "odds_ratio"), step("s2", "pool")];

describe("the plan's measure", () => {
  it("names each effect_sizes step whose measure is not the selection's", () => {
    expect(mismatches(plan, AnalysisMeasure_Kind.OddsRatio)).toEqual([]);
    expect(mismatches(plan, AnalysisMeasure_Kind.RiskRatio)).toEqual([{ step: "s1", has: "odds_ratio", wants: "risk_ratio" }]);
    expect(mismatches(plan, AnalysisMeasure_Kind.Unspecified)).toEqual([]);
    expect(mismatches([step("s3", "effect_sizes")], AnalysisMeasure_Kind.RiskRatio)).toEqual([]);
  });

  it("sets the measure of each effect_sizes step the library's values name, and leaves any other step as written", () => {
    const edited = [...plan, step("s3", "effect_sizes", "log_odds")];
    const { plan: next, updated, left } = retargeted(edited, AnalysisMeasure_Kind.RiskRatio);
    expect(updated).toEqual(["s1"]);
    expect(left).toEqual([{ step: "s3", has: "log_odds", wants: "risk_ratio" }]);
    expect(next[0]!.params).toEqual([{ name: "measure", value: "risk_ratio" }]);
    expect(next[1]).toBe(edited[1]);
    expect(next[2]).toBe(edited[2]);
    expect(edited[0]!.params[0]!.value).toBe("odds_ratio");
  });

  it("writes the measure with the plan in one patch, and says old and new, and the steps changed or left", () => {
    const { patch, note } = measureChange(plan, AnalysisMeasure_Kind.OddsRatio, AnalysisMeasure_Kind.RiskRatio);
    expect(patch.selection).toEqual({ measure: AnalysisMeasure_Kind.RiskRatio });
    expect(patch.plan![0]!.params[0]!.value).toBe("risk_ratio");
    expect(note).toBe("Measure changed from Odds ratio to Risk ratio. The plan's step s1 (effect_sizes) now computes risk_ratio.");
    const odd = measureChange([step("s1", "effect_sizes", "log_odds")], AnalysisMeasure_Kind.OddsRatio, AnalysisMeasure_Kind.RiskRatio);
    expect(odd.patch.plan).toBeUndefined();
    expect(odd.note).toContain("Left as written: step s1, which names log_odds.");
  });
});
