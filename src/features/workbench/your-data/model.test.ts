import { AnalysisFilter_Operator, AnalysisMeasure_Kind, UnsignedClient, Value_Kind, type AnalysisComparability, type AnalysisFilter, type AnalysisSelection, type Result, type Run, type Value } from "@metacensus/library-api";
import { describe, expect, it, vi } from "vitest";
import { createFake } from "../fake/fake";
import { draftFor, type SpecPatch } from "../spec/model";
import { SpecStore } from "../spec/store";
import { RUN, TOPIC } from "../fake/fixtures";
import { fakeFetch } from "../fake/serve";
import { CLAUSE_FIELDS, OTHER_FIELDS, yourDataFixture } from "./fixtures";
import {
  fieldOf,
  fitOf,
  filterText,
  filtersOf,
  groupsOf,
  isSparse,
  keeps,
  keepsText,
  dataOf,
  mapLimit,
  readRunResults,
  plural,
  statsOf,
  toggled,
  type RunData,
} from "./model";

const filter = (field: string, values: string[], operator = AnalysisFilter_Operator.In): AnalysisFilter => ({
  field,
  operator,
  values,
  acts: [],
});

const readWith = async (names = CLAUSE_FIELDS, spy?: (resultId: string) => void) => {
  const fixture = yourDataFixture(names);
  const fetch = fakeFetch(createFake({ fixture }));
  const unsigned = new UnsignedClient({ baseUrl: "", fetch });
  const { vocabularies, results } = await readRunResults(
    {
      listVocabularies: (req) => unsigned.listVocabularies(req),
      getResult: (req) => {
        spy?.(req.resultId);
        return unsigned.getResult(req);
      },
      listResults: (req) => unsigned.listResults(req),
    },
    TOPIC,
    RUN,
    "s001",
  );
  return dataOf(fixture.runs[0]!, "s001", vocabularies, results);
};
const read = () => readWith();

describe("the run's data", () => {
  it("reads the frame's fields and the rows of the schema version's results, and no other", async () => {
    const read = vi.fn();
    const data = await readWith(CLAUSE_FIELDS, read);
    expect(read).toHaveBeenCalledTimes(3);
    expect(data.rows).toHaveLength(8);
    expect(data.rows.every((row) => row.key && row.paperId !== "paper-0")).toBe(true);
  });

  it("reads the frame's fields through the run routes", async () => {
    const data = await read();
    expect(data.fields.map((f) => [f.name, f.required])).toEqual([
      ["outcome", true],
      ["exposure", true],
      ["comparator", true],
      ["setting", false],
      ["region", false],
    ]);
    expect(data.rows).toHaveLength(8);
  });

  it("counts each value's rows and studies, listing a vocabulary's unused entries", async () => {
    const data = await read();
    const { values, fill } = statsOf(data, fieldOf(data, "outcome")!);
    expect(fill).toBe(1);
    expect(values.map((v) => [v.label, v.rows, v.studies])).toEqual([
      ["toxicity", 4, 3],
      ["response", 4, 3],
      ["survival", 0, 0],
    ]);
  });

  it("lists free values most rows first, and a sparse field's fill", async () => {
    const data = await read();
    expect(statsOf(data, fieldOf(data, "setting")!).values.map((v) => [v.id, v.rows, v.studies])).toEqual([
      ["inpatient", 5, 2],
      ["outpatient", 3, 1],
    ]);
    expect(plural(1, "study", "studies")).toBe("1 study");
    expect(plural(3, "study", "studies")).toBe("3 studies");
    const region = statsOf(data, fieldOf(data, "region")!);
    expect(region.fill).toBe(1 / 8);
    expect(isSparse(region.fill)).toBe(true);
    expect(isSparse(1)).toBe(false);
  });

  it("keeps the rows and studies every filter keeps", async () => {
    const data = await read();
    const clauses = [filter("outcome", ["toxicity"]), filter("exposure", ["variant"]), filter("comparator", ["wild type"])];
    expect(keeps(data, clauses)).toEqual({ rows: 4, ofRows: 8, studies: 3, ofStudies: 3 });
    const inpatient = keeps(data, [...clauses, filter("setting", ["inpatient"])]);
    expect(keepsText(inpatient)).toBe("Keeps 3 of 8 rows · 2 of 3 studies");
    expect(keeps(data, [filter("outcome", ["toxicity"], AnalysisFilter_Operator.NotIn)]).rows).toBe(4);
    expect(keeps(data, [])).toEqual({ rows: 8, ofRows: 8, studies: 3, ofStudies: 3 });
  });

  it("words a filter, labelled by its vocabulary", async () => {
    const data = await read();
    expect(filterText(data, filter("outcome", ["toxicity", "response"]))).toBe("toxicity, response");
    expect(filterText(data, filter("outcome", ["toxicity"], AnalysisFilter_Operator.NotIn))).toBe("not toxicity");
    expect(filterText(undefined, undefined)).toBe("Not set");
  });

  it("groups the fields the clauses leave, the required ones first", async () => {
    const data = await read();
    expect(groupsOf(data.fields, new Set()).map((g) => [g.title, g.fields.map((f) => f.name)])).toEqual([
      ["Usual fields", ["outcome", "exposure", "comparator"]],
      ["finding", ["setting", "region"]],
    ]);
    expect(groupsOf(data.fields, new Set(["outcome", "exposure", "comparator", "setting"])).map((g) => g.title)).toEqual(["finding"]);
  });

  it("orders a selection's clauses before its filters, and toggles a value", () => {
    const selection = { runId: RUN, schemaVersion: "s001", measure: AnalysisMeasure_Kind.OddsRatio, includeDerived: false, filters: [filter("setting", ["a"])], outcome: filter("outcome", ["x"]) };
    expect(filtersOf(selection).map((f) => f.field)).toEqual(["outcome", "setting"]);
    expect(toggled(["a", "b"], "a")).toEqual(["b"]);
    expect(toggled(["a"], "b")).toEqual(["a", "b"]);
  });

  it("counts a derived field's values only when the selection includes derived values", async () => {
    const data = await read();
    const derived: RunData = { ...data, fields: data.fields.map((f) => (f.name === "setting" ? { ...f, derived: true } : f)) };
    const field = fieldOf(derived, "setting")!;
    expect(statsOf(derived, field, false)).toMatchObject({ fill: 0 });
    expect(statsOf(derived, field, true).fill).toBe(1);
    expect(keeps(derived, [filter("setting", ["inpatient"])], false).rows).toBe(0);
    expect(keeps(derived, [filter("setting", ["inpatient"])], true).rows).toBe(5);
  });

  it("applies a filter on a parent entity to its child rows through the parent chain", () => {
    const row = (entity: string, key: string, parentKey: string, paperId: string, cells: Record<string, string[]>) => ({
      entity,
      key,
      parentKey,
      paperId,
      cells,
    });
    const data: RunData = {
      parents: { study: "", finding: "study" },
      fields: [
        { name: "region", type: "string", entity: "study", description: "", required: false, derived: false, vocabulary: "r" },
        { name: "outcome", type: "string", entity: "finding", description: "", required: false, derived: false, vocabulary: "o" },
      ],
      countFields: [],
      defaultCounts: undefined,
      rows: [
        row("study", "s1", "", "p1", { region: ["EU"] }),
        row("finding", "f1", "s1", "p1", { outcome: ["tox"] }),
        row("finding", "f2", "s1", "p1", { outcome: ["resp"] }),
        row("study", "s2", "", "p2", { region: ["US"] }),
        row("finding", "f3", "s2", "p2", { outcome: ["tox"] }),
      ],
      vocabularies: {},
    };
    expect(keeps(data, [filter("outcome", ["tox"])])).toEqual({ rows: 2, ofRows: 3, studies: 2, ofStudies: 2 });
    expect(keeps(data, [filter("outcome", ["tox"]), filter("region", ["EU"])])).toEqual({ rows: 1, ofRows: 3, studies: 1, ofStudies: 2 });
    expect(keeps(data, [filter("region", ["EU"])])).toEqual({ rows: 1, ofRows: 2, studies: 1, ofStudies: 2 });
  });

  it("reads at most a few results at once, keeping their order", async () => {
    let live = 0;
    let most = 0;
    const out = await mapLimit(Array.from({ length: 20 }, (_, i) => i), 6, async (i) => {
      most = Math.max(most, ++live);
      await new Promise((resolve) => setTimeout(resolve, 1));
      live--;
      return i * 2;
    });
    expect(most).toBe(6);
    expect(out).toEqual(Array.from({ length: 20 }, (_, i) => i * 2));
  });

  it("offers only fields with a vocabulary, and sets a held draft's clauses by any field through to the create", async () => {
    const data = await readWith(OTHER_FIELDS);
    const groups = groupsOf(data.fields, new Set());
    expect(groups.flatMap((g) => g.fields.map((f) => f.name))).toContain("outcome_clean");
    expect(groupsOf([{ ...data.fields[0]!, vocabulary: "" }], new Set())).toEqual([]);

    const api = new UnsignedClient({ baseUrl: "", fetch: fakeFetch(createFake({ fixture: yourDataFixture(OTHER_FIELDS) })) });
    const store = new SpecStore(api, TOPIC);
    store.read({ draft: draftFor(RUN, "s001") });
    const set = (patch: SpecPatch) => store.write(patch);
    expect((await set({ selection: { outcome: filter("outcome_clean", ["toxicity"]) } })).kind).toBe("held");
    expect((await set({ selection: { exposure: filter("variant", ["variant"]) } })).kind).toBe("held");
    expect((await set({ selection: { comparator: filter("arm", ["wild type"]) } })).kind).toBe("held");
    const created = await set({ selection: { measure: AnalysisMeasure_Kind.OddsRatio } });
    expect(created.kind).toBe("created");
  });
});

describe("the fit of a study to the question", () => {
  const row = (key: string, entity: string, parentKey: string, cells: Record<string, string[]>) => ({ paperId: key.split("/")[0]!, entity, key, parentKey, cells });
  const field = (name: string, entity: string, vocabulary = name) => ({ name, type: "string", entity, description: "", required: false, derived: false, vocabulary });
  const data: RunData = {
    parents: { finding: "", arm: "finding" },
    fields: [field("outcome", "finding"), field("group", "arm"), field("setting", "finding")],
    countFields: [],
    defaultCounts: undefined,
    vocabularies: {},
    rows: [
      row("a/f", "finding", "", { outcome: ["toxicity"], setting: ["inpatient"] }),
      row("a/f/x", "arm", "a/f", { group: ["variant"] }),
      row("a/f/c", "arm", "a/f", { group: ["wild"] }),
      row("b/f", "finding", "", { outcome: ["response"] }),
      row("b/f/x", "arm", "b/f", { group: ["variant"] }),
      row("c/f", "finding", "", {}),
      row("c/f/x", "arm", "c/f", { group: ["variant"] }),
    ],
  };
  const selection = (over: Partial<AnalysisSelection> = {}): AnalysisSelection => ({
    runId: "r",
    schemaVersion: "s",
    outcome: filter("outcome", ["toxicity"]),
    exposure: filter("group", ["variant"]),
    comparator: filter("group", ["wild"]),
    measure: AnalysisMeasure_Kind.OddsRatio,
    includeDerived: true,
    filters: [],
    ...over,
  });
  const study = (paperId: string, rowId: string, exposedRowId = "", comparatorRowId = "") => ({ paperId, rowId, why: "", acts: [], exposedRowId, comparatorRowId });
  const comparability = (studies: ReturnType<typeof study>[], exclusions: string[] = []): AnalysisComparability => ({
    variants: [],
    overlaps: [],
    studies,
    exclusions: exclusions.map((paperId) => ({ paperId, why: "", acts: [] })),
  });

  it("reads each clause from the row or its parents, and separates a contradiction from a missing value", () => {
    const fits = fitOf(data, selection({ counts: { events: "e", total: "t" } }), comparability([study("a", "", "a/f/x", "a/f/c"), study("b", "", "b/f/x", "b/f/c"), study("c", "", "c/f/x", "a/f/c")]));
    expect(fits.get("a")).toEqual({ fails: [], unsaid: [] });
    expect(fits.get("b")!.fails).toEqual(["The exposed group: Outcome is response, and the question keeps toxicity."]);
    expect(fits.get("c")).toEqual({ fails: [], unsaid: [expect.objectContaining({ text: "The exposed group: Outcome: No value in this field.", field: "outcome" })] });
  });

  it("says a reason once for both groups when both rows give it, and a reason of one group for that group", () => {
    const both = fitOf(data, selection({ counts: { events: "e", total: "t" }, outcome: filter("outcome", ["response"]) }), comparability([study("a", "", "a/f/x", "a/f/c")]));
    expect(both.get("a")!.fails).toEqual(["Both groups: Outcome is toxicity, and the question keeps response."]);
  });

  it("leaves out the bracket where the field is named as the clause is, and says a field as a reader does", () => {
    const named = { ...data, fields: [...data.fields.map((f) => (f.name === "group" ? { ...f, name: "exposure_group" } : f))], rows: data.rows.map((r) => ({ ...r, cells: r.cells.group ? { exposure_group: r.cells.group } : r.cells })) };
    const fits = fitOf(named, selection({ comparator: undefined, exposure: filter("exposure_group", ["wild"]) }), comparability([study("a", "a/f/x")]));
    expect(fits.get("a")!.fails).toEqual(["Exposure (exposure group) is variant, and the question keeps wild."]);
  });

  it("checks the exposed row against the exposure and the comparator row against the comparator", () => {
    const swapped = fitOf(data, selection({ counts: { events: "e", total: "t" } }), comparability([study("a", "", "a/f/c", "a/f/x")]));
    expect(swapped.get("a")!.fails).toEqual([
      "The exposed group: Exposure (group) is wild, and the question keeps variant.",
      "The comparator group: Comparator (group) is variant, and the question keeps wild.",
    ]);
  });

  it("without counts holds the one row to the outcome, both arms and every filter", () => {
    const fits = fitOf(data, selection({ exposure: filter("group", ["variant"]), comparator: undefined, filters: [filter("setting", ["outpatient"])] }), comparability([study("a", "a/f/x"), study("b", "b/f/x")]));
    expect(fits.get("a")!.fails).toEqual(["setting is inpatient, and the question keeps outpatient."]);
    expect(fits.get("b")!.fails).toHaveLength(1);
    expect(fits.get("b")!.unsaid.map((u) => u.text)).toEqual(["setting: No value in this field."]);
  });

  it("drops a value a NotIn filter names, and leaves out a study left out or whose row is not read", () => {
    const dropped = fitOf(data, selection({ comparator: undefined, outcome: filter("outcome", ["toxicity"], AnalysisFilter_Operator.NotIn) }), comparability([study("a", "a/f/x"), study("z", "z/f/x")], ["b"]));
    expect(dropped.get("a")!.fails).toEqual(["Outcome is toxicity, and the question drops toxicity."]);
    expect(dropped.has("z")).toBe(false);
    expect(fitOf(data, selection(), comparability([study("b", "b/f/x")], ["b"])).has("b")).toBe(false);
  });

  it("shows what the paper printed where a row has no value, through the field the schema names, and says nothing more without it", () => {
    const withPrinted = {
      ...data,
      fields: [...data.fields.map((f) => (f.name === "outcome" ? { ...f, printedField: "outcome_text" } : f)), field("outcome_text", "finding")],
      rows: data.rows.map((r) => (r.key === "c/f" ? { ...r, printed: { outcome_text: ["grade 2 rash"] } } : r)),
    };
    const sel = selection({ comparator: undefined });
    const held = comparability([study("c", "c/f/x")]);
    expect(fitOf(withPrinted, sel, held).get("c")!.unsaid.map((u) => u.text)).toEqual(['Outcome: No value in this field. The paper printed "grade 2 rash".']);
    expect(fitOf(data, sel, held).get("c")!.unsaid.map((u) => u.text)).toEqual(["Outcome: No value in this field."]);
    const empty = { ...withPrinted, rows: data.rows };
    expect(fitOf(empty, sel, held).get("c")!.unsaid.map((u) => u.text)).toEqual(["Outcome: No value in this field."]);
  });

  it("reads a value from the nearest ancestor that holds it, however far up", () => {
    const deep = {
      ...data,
      parents: { finding: "", arm: "finding", detail: "arm" },
      fields: [...data.fields],
      rows: [...data.rows, row("a/f/x/d", "detail", "a/f/x", {})],
    };
    expect(fitOf(deep, selection({ comparator: undefined, exposure: undefined }), comparability([study("a", "a/f/x/d")])).get("a")).toEqual({ fails: [], unsaid: [] });
    expect(fitOf(deep, selection({ comparator: undefined, outcome: filter("outcome", ["response"]) }), comparability([study("a", "a/f/x/d")])).get("a")!.fails).toHaveLength(1);
  });

  it("reads a pending term, an empty cell and a Missing value as not saying, and shows what a pending term printed", () => {
    const value = (kind: Value_Kind, over: object = {}) => ({ kind, text: "", number: "", flag: false, missing: "", ...over }) as unknown as Value;
    const cellsOf = (values: Value[] | undefined) => (values ? [{ field: "outcome", values, evidenceKeys: [] }] : []);
    const resultOf = (key: string, values: Value[] | undefined) =>
      ({ paperId: key, schemaVersion: "s", rows: [{ entity: "finding", key, parentKey: "", cells: cellsOf(values) }] }) as unknown as Result;
    const run = { frames: [{ version: "s", entities: [{ name: "finding", parent: "", fields: [{ name: "outcome", type: "string", mode: "stated", required: false, vocabulary: "v", printedField: "" }] }] }] } as unknown as Run;
    const read = dataOf(run, "s", [], [
      resultOf("pending", [value(Value_Kind.Term, { term: { vocabulary: "v", id: "", printed: "rash, grade 2" } })]),
      resultOf("empty", []),
      resultOf("missing", [value(Value_Kind.Missing, { missing: "not_reported" })]),
      resultOf("coded", [value(Value_Kind.Term, { term: { vocabulary: "v", id: "response", printed: "response" } })]),
    ]);
    const fits = fitOf(read, selection({ comparator: undefined, exposure: undefined }), comparability(["pending", "empty", "missing", "coded"].map((key) => study(key, key))));
    const said = (key: string) => fits.get(key)!.unsaid.map((u) => u.text);
    expect(fits.get("pending")!.fails).toEqual([]);
    expect(said("pending")).toEqual(['Outcome: No value in this field. Its code is pending: the paper printed "rash, grade 2".']);
    expect(said("empty")).toEqual(["Outcome: No value in this field."]);
    expect(said("missing")).toEqual(["Outcome: No value in this field."]);
    expect(fits.get("coded")!.fails).toHaveLength(1);
  });

  it("names another field of the same printed label that holds a value on the row or an ancestor", () => {
    const alt = {
      ...data,
      fields: [...data.fields.map((f) => (f.name === "outcome" ? { ...f, printedField: "label" } : f)), { ...field("outcome_alt", "finding"), printedField: "label" }, { ...field("elsewhere", "finding"), printedField: "other" }],
      rows: data.rows.map((r) => (r.key === "c/f" ? { ...r, cells: { outcome_alt: ["response"], elsewhere: ["x"] } } : r)),
    };
    const unsaid = fitOf(alt, selection({ comparator: undefined, exposure: undefined }), comparability([study("c", "c/f/x")])).get("c")!.unsaid;
    expect(unsaid).toEqual([{ text: "Outcome: No value in this field. Recorded under outcome alt.", field: "outcome", under: "outcome alt" }]);
    const unlinked = { ...alt, fields: alt.fields.map((f) => (f.name === "outcome_alt" ? { ...f, printedField: "other" } : f)) };
    expect(fitOf(unlinked, selection({ comparator: undefined, exposure: undefined }), comparability([study("c", "c/f/x")])).get("c")!.unsaid[0]!.under).toBeUndefined();
  });

  it("reads a field two entities share from the entity the row's own chain holds", () => {
    const shared = { ...data, fields: [...data.fields, field("outcome", "cohort")], rows: [...data.rows, row("d/k", "cohort", "", { outcome: ["toxicity"] })] };
    expect(fitOf(shared, selection({ comparator: undefined, exposure: undefined }), comparability([study("d", "d/k")])).get("d")).toEqual({ fails: [], unsaid: [] });
  });

  it("reads a derived value only when the selection keeps derived values", () => {
    const derived = { ...data, fields: data.fields.map((f) => (f.name === "outcome" ? { ...f, derived: true } : f)) };
    const study_ = comparability([study("a", "a/f/x")]);
    expect(fitOf(derived, selection({ comparator: undefined, includeDerived: false }), study_).get("a")!.unsaid).toHaveLength(1);
    expect(fitOf(derived, selection({ comparator: undefined, includeDerived: true }), study_).get("a")).toEqual({ fails: [], unsaid: [] });
  });
});
