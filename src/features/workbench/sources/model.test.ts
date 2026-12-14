import { ResultEvidence_Kind } from "@metacensus/library-api";
import { describe, expect, it } from "vitest";
import { RESULT_FIELDS } from "@/features/reviewer-workspace/model/drilldown/fieldMap";
import { PASSAGE, sourcedFixture } from "./fixtures";
import { quoteOf, soughtOf, sourceOf, whereOf, type SourceContext } from "./model";

const fixture = sourcedFixture();
const context: SourceContext = {
  analysis: fixture.analyses[0],
  run: fixture.runs[0],
  results: new Map(fixture.results.map((r) => [r.paperId, r])),
};
const name = (paperId: string) => `Paper ${paperId}`;

describe("a sourced value", () => {
  it("pooled, reads as its estimate and interval, computed from the studies and printed nowhere", () => {
    expect(sourceOf("s1/estimate", context)).toEqual({
      label: "Pooled odds ratio",
      value: "1.80 (95% CI 1.30 to 2.40)",
      how: "Pooled by step s1 from 3 studies",
      printed: [],
    });
  });

  it("of a study, is rebuilt from the cells it names, and printed where they rest", () => {
    const source = sourceOf("s1/ci95_upper/p1-0", context)!;
    expect(source).toMatchObject({ label: "Odds ratio", paperId: "p1", value: "1.80 (95% CI 1.10 to 2.90)", how: "Rebuilt by step s1 from the row's effect size" });
    expect(source.printed.map((p) => [p.paperId, whereOf(p.evidence)])).toEqual([["p1", "Table 2, Row 1, odds ratio"]]);
    expect(sourceOf("s1/weight/p1-0", context)).toMatchObject({ label: "Weight", paperId: "p1", value: "0.41", printed: [] });
  });

  it("any other value of the receipt says the step that recorded it", () => {
    expect(sourceOf("s1/i_squared", context)).toEqual({ label: "i squared", value: "12.50", how: "Recorded by step s1", printed: [] });
  });

  it("a row's cell reads as printed, says how its field is obtained, and where it rests", () => {
    const source = sourceOf(`p1-0/${RESULT_FIELDS.estimate}`, context)!;
    expect(source).toMatchObject({ paperId: "p1", value: "1.8", how: "Printed in the paper" });
    expect(source.printed.map((p) => p.evidence.text)).toEqual([PASSAGE]);
    expect(soughtOf(source, source.printed[0]!)).toEqual([PASSAGE, "1.8"]);
  });

  it("has no source until what names it is read", () => {
    expect(sourceOf("s1/estimate", { results: new Map() })).toBeUndefined();
    expect(sourceOf("p9-0/estimate", context)).toBeUndefined();
  });

  it("is quoted to the agent by its study and what it measures, as it reads", () => {
    expect(quoteOf(sourceOf("s1/estimate/p2-0", context)!, name)).toEqual({ element: "Paper p2, Odds ratio", text: "2.10 (95% CI 1.20 to 3.70)" });
    expect(quoteOf(sourceOf("s1/estimate", context)!, name)).toEqual({ element: "Pooled odds ratio", text: "1.80 (95% CI 1.30 to 2.40)" });
  });
});

describe("where a place is", () => {
  const at = (kind: ResultEvidence_Kind, ref: string, where: string) => whereOf({ key: "k", kind, ref, at: where, text: "" });

  it("names its table or figure as the paper numbers it, then where in it", () => {
    expect(at(ResultEvidence_Kind.Table, "3", "row 2")).toBe("Table 3, row 2");
    expect(at(ResultEvidence_Kind.Figure, "1B", "")).toBe("Figure 1B");
    expect(at(ResultEvidence_Kind.Quote, "", "Methods")).toBe("Methods");
    expect(at(ResultEvidence_Kind.Quote, "", "")).toBe("The paper's text");
  });
});
