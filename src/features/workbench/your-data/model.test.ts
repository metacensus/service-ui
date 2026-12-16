import { AnalysisFilter_Operator, AnalysisMeasure_Kind, Client, UnsignedClient, type AnalysisFilter } from "@metacensus/library-api";
import { describe, expect, it, vi } from "vitest";
import { createFake } from "../fake/fake";
import { draftFor, type SpecPatch } from "../spec/model";
import { SpecStore } from "../spec/store";
import { RUN, TOPIC } from "../fake/fixtures";
import { fakeFetch } from "../fake/serve";
import { CLAUSE_FIELDS, OTHER_FIELDS, yourDataFixture } from "./fixtures";
import {
  fieldOf,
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
  const client = new Client({ baseUrl: "", fetch });
  const { vocabularies, results } = await readRunResults(
    {
      listVocabularies: (req) => unsigned.listVocabularies(req),
      getResult: (req) => {
        spy?.(req.resultId);
        return unsigned.getResult(req);
      },
      listResults: (req) => client.listResults(req),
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
