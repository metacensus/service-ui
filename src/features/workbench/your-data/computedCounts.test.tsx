import { AnalysisFilter_Operator, type AnalysisCounts, type AnalysisFilter, type Run, type RunFrame_Field } from "@metacensus/library-api";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SPEC, TITLES, studiesFixture } from "../studies/fixtures";
import { studyRows } from "../studies/model";
import { StudiesView, type StudiesViewProps } from "../studies/Studies";
import { CLAUSE_FIELDS, yourDataFixture } from "./fixtures";
import { computedChange, computedReason, dataOf, keeps, leftOutByCounts } from "./model";

const filter = (field: string, values: string[]): AnalysisFilter => ({ field, operator: AnalysisFilter_Operator.In, values, acts: [] });
const clauses = [filter("outcome", ["toxicity"]), filter("exposure", ["variant"]), filter("comparator", ["wild type"])];
const counts: AnalysisCounts = { events: "n_events", total: "n_total" };

/** The your-data fixture's run with two count fields, each field named in `how` given that change. */
const dataWith = (how: Record<string, Partial<RunFrame_Field>>) => {
  const fixture = yourDataFixture(CLAUSE_FIELDS, ["n_events", "n_total"]);
  const run: Run = {
    ...fixture.runs[0]!,
    frames: fixture.runs[0]!.frames.map((frame) => ({
      ...frame,
      entities: frame.entities.map((entity) => ({
        ...entity,
        fields: entity.fields.map((field) => ({ ...field, ...how[field.name] })),
      })),
    })),
  };
  return dataOf(run, "s001", [], fixture.results);
};

const rule = { mode: "computed" };
const everyStudy = { rows: 0, ofRows: 8, studies: 0, ofStudies: 3 };

describe("a count a rule computes, under reported values", () => {
  it("leaves out every row and study when the events field is computed", () => {
    expect(keeps(dataWith({ n_events: rule }), clauses, false, counts)).toEqual(everyStudy);
  });

  it("leaves them out when the total field is computed, or the frame says a rule computes it", () => {
    expect(keeps(dataWith({ n_total: rule }), clauses, false, counts)).toEqual(everyStudy);
    const set = { computed: { expression: "", inputs: [] } } as unknown as Partial<RunFrame_Field>;
    expect(keeps(dataWith({ n_total: set }), clauses, false, counts)).toEqual(everyStudy);
  });

  it("names the count and says a rule computed it, and what to change", () => {
    const data = dataWith({ n_events: rule });
    const { computed, papers } = leftOutByCounts(data, clauses, false, counts);
    expect(papers.sort()).toEqual(["paper-1", "paper-2", "paper-3"]);
    expect(computedReason(computed)).toBe('the events count (n_events) is computed by a rule, and Values is set to "Reported".');
    expect(computedReason(leftOutByCounts(dataWith({ n_events: rule, n_total: rule }), clauses, false, counts).computed)).toBe(
      'the events count (n_events) and the total count (n_total) are computed by a rule, and Values is set to "Reported".',
    );
    expect(computedChange).toBe('Under Your data, set Values to "Reported and derived" or choose other Counts.');
  });

  it("agrees with the studies it counts: the studies left out are those it does not keep", () => {
    const data = dataWith({ n_events: rule });
    const out = leftOutByCounts(data, clauses, false, counts);
    expect(out.papers).toHaveLength(keeps(data, clauses, true, counts).studies - keeps(data, clauses, false, counts).studies);
  });

  it("changes nothing with derived values included, with no counts set, or with a count a rule does not compute", () => {
    const data = dataWith({ n_events: rule });
    const plain = { rows: 4, ofRows: 8, studies: 3, ofStudies: 3 };
    expect(keeps(data, clauses, true, counts)).toEqual(plain);
    expect(keeps(data, clauses, false, undefined)).toEqual(plain);
    expect(keeps(dataWith({}), clauses, false, counts)).toEqual(plain);
    expect(leftOutByCounts(data, clauses, true, counts)).toEqual({ computed: [], papers: [] });
    expect(leftOutByCounts(dataWith({}), clauses, false, counts)).toEqual({ computed: [], papers: [] });
  });

  it("holds today's behaviour for a value read through a rule and a value with no evidence", () => {
    const plain = { rows: 4, ofRows: 8, studies: 3, ofStudies: 3 };
    for (const mode of ["read", "stated", "free", ""]) {
      expect(keeps(dataWith({ n_events: { mode }, n_total: { mode } }), clauses, false, counts)).toEqual(plain);
    }
  });

  it("does not apply a computed count held by an entity the rows are not under", () => {
    const data = dataWith({ n_events: rule });
    const elsewhere = { ...data, fields: data.fields.map((field) => (field.name === "n_events" ? { ...field, entity: "arm" } : field)) };
    expect(keeps(elsewhere, clauses, false, counts)).toEqual({ rows: 4, ofRows: 8, studies: 3, ofStudies: 3 });
  });
});

describe("the studies list under a computed count", () => {
  const fixture = studiesFixture();
  const spec = fixture.specs.find((s) => s.id === SPEC)!;
  const results = new Map(fixture.results.map((r) => [r.paperId, r]));
  const known = { comparability: spec.comparability, inclusion: spec.preview?.inclusion };
  const reason = "The events count (n_events) is computed by a rule, and Values is set to \"Reported\".";
  const computed = [{ role: "events" as const, field: "n_events" }];
  const refused = new Map([["p1", reason], ["p5", reason]]);
  const view = (over: Partial<StudiesViewProps> = {}) =>
    renderToStaticMarkup(
      <StudiesView
        inclusion={spec.preview!.inclusion!}
        notPoolable={[]}
        confirmation={undefined}
        rows={studyRows(spec.comparability, known, results, undefined, refused)}
        choices={0}
        name={(id) => TITLES[id] ?? id}
        run={fixture.runs[0]}
        results={results}
        folded={false}
        onReopen={vi.fn()}
        onLeaveOut={vi.fn()}
        onPutBack={vi.fn()}
        onConfirm={vi.fn()}
        busy={false}
        computed={computed}
        {...over}
      />,
    );

  it("shows a study the spec holds as left out, with the reason, and offers neither Leave out nor Put back for it", () => {
    const rows = studyRows(spec.comparability, known, results, undefined, refused);
    expect(rows.filter((row) => row.refused).map((row) => [row.paperId, row.state, row.reason])).toEqual([
      ["p1", "left out", reason],
      ["p5", "left out", reason],
    ]);
    const html = view();
    expect(html).toContain("The events count (n_events) is computed by a rule");
    expect(html).not.toContain('aria-label="Leave out Nadir toxicity after fluorouracil"');
    expect(html).not.toContain('aria-label="Put back Nadir toxicity after fluorouracil"');
    expect(html).toContain('aria-label="Leave out Dose-limiting events in a cohort"');
  });

  it("tells the member before running that the analysis refuses them, and what they can change", () => {
    const html = view();
    expect(html).toContain("2 studies the spec holds are left out");
    expect(html).toContain("The analysis refuses them, so it would fail.");
    expect(html).toContain("set Values to &quot;Reported and derived&quot; or choose other Counts.");
  });

  it("says every study is left out, and why, instead of an unexplained zero", () => {
    const html = view({ inclusion: undefined, rowsKept: 0, every: true });
    expect(html).toContain("Every study is left out by its count.");
    expect(html).toContain("Every study is left out: the events count (n_events) is computed by a rule");
    expect(html).not.toContain("No row matches these filters");
    expect(view({ inclusion: undefined, rowsKept: 0 })).toContain("No row matches these filters");
  });

  it("says nothing without a computed count, and with derived values included", () => {
    const html = view({ computed: [], rows: studyRows(spec.comparability, known, results) });
    expect(html).not.toContain("computed by a rule");
    expect(html).not.toContain("so it would fail");
  });
});
