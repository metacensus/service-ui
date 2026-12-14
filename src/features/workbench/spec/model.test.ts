import { AnalysisFilter_Operator, AnalysisMeasure_Kind } from "@metacensus/library-api";
import { describe, expect, it } from "vitest";
import { applyPatch, draftFor, isComplete } from "./model";

const filter = (field: string) => ({ field, operator: AnalysisFilter_Operator.In, values: ["a"], acts: [] });

describe("the spec model", () => {
  it("merges a patch's selection one level down and replaces the rest", () => {
    const draft = draftFor("run-1", "s001");
    const next = applyPatch(draft, { question: "Q", selection: { outcome: filter("outcome") } });
    expect(next.question).toBe("Q");
    expect(next.selection).toMatchObject({ runId: "run-1", schemaVersion: "s001", outcome: filter("outcome") });
    expect(next.plan).toBe(draft.plan);
  });

  it("is complete once outcome, exposure, comparator and measure are set", () => {
    const partial = applyPatch(draftFor("run-1", "s001"), {
      selection: { outcome: filter("outcome"), exposure: filter("exposure"), comparator: filter("comparator") },
    });
    expect(isComplete(partial)).toBe(false);
    expect(isComplete(applyPatch(partial, { selection: { measure: AnalysisMeasure_Kind.OddsRatio } }))).toBe(true);
  });
});
