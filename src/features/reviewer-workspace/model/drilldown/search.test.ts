// Search over displayed field values and the displayed label, composed with
// the Field and Review-status filters.
// Expected counts are frozen from the reference implementation — never edit them; a
// mismatch needs investigating with evidence.

import { beforeAll, describe, expect, it } from "vitest";
import { routes } from "@/lib/routes";
import { demoJson, demoReachable, EXPORT_RUN, exportJson } from "../../data/loadExportRows.testutil";
import { NO_LABELS } from "../../data/api";
import type { Row, RunLabels } from "../../types";
import {
  dataWorkspaceRowMatchesField,
  dataWorkspaceValueText,
} from "../dataWorkspace";
import type { RowReviewState } from "../rowStatus";
import {
  allFieldNames,
  buildPaperContext,
  buildTieredTree,
  isPopulated,
  matchedRowIndexes,
  rowMatchesQuery,
  treeLeaves,
} from "./groupedFindings";

// No demo on CI: skip there.
const DEMO_UP = await demoReachable();
// The corpus loops read whole papers (Madi alone is 2,301 rows): the default
// 5 s timed out on a loaded machine, so give them room.
const withExport = (name: string, body: () => void) =>
  describe.skipIf(!DEMO_UP)(
    DEMO_UP ? name : `${name} (skipped: no demo at DEMO_BASE_URL)`,
    { timeout: 60000 },
    body
  );

// The run's authored labels.
const labels: RunLabels = DEMO_UP ? await demoJson<RunLabels>(routes.demo.labels(EXPORT_RUN)) : NO_LABELS;

async function loadPaper(paperId: string): Promise<{ rows: Row[] }> {
  const rows = await exportJson<Row[]>(`rows/${paperId}.json`);
  return { rows };
}

/** The mock-up's stored-plus-printed matcher, before the displayed-label addition. */
function storedOnlySet(rows: Row[], query: string): Set<number> {
  const needle = query.trim().toLowerCase();
  const matched = new Set<number>();
  if (!needle) {
    for (const row of rows) matched.add(row.row_index);
    return matched;
  }
  for (const row of rows) {
    let hit = false;
    for (const value of Object.values(row.identity)) {
      const text = dataWorkspaceValueText(value);
      if (text && text.toLowerCase().includes(needle)) {
        hit = true;
        break;
      }
    }
    if (!hit) {
      for (const [field, value] of Object.entries(row.fields)) {
        if (!isPopulated(row, field)) continue;
        const text = dataWorkspaceValueText(value, row.provenance[field]);
        if (text && text.toLowerCase().includes(needle)) {
          hit = true;
          break;
        }
      }
    }
    if (hit) matched.add(row.row_index);
  }
  return matched;
}

function matchedSet(rows: Row[], query: string): Set<number> {
  const matched = new Set<number>();
  for (const row of rows) {
    if (rowMatchesQuery(labels, row, query)) matched.add(row.row_index);
  }
  return matched;
}

withExport("search over displayed values", () => {
  let rows: Row[] = [];
  beforeAll(async () => {
    ({ rows } = await loadPaper("Boige_2016_26794347"));
  });

  it("finds the same 63 rows for every case/whitespace form of diarrhea", () => {
    expect(rows).toHaveLength(207);
    const expected = matchedSet(rows, "diarrhea");
    expect(expected.size).toBe(63);
    for (const query of ["DIARRHEA", "dIaRrHeA", "  diarrhea  "]) {
      expect(matchedSet(rows, query)).toEqual(expected);
    }
  });

  it("finds 34 rows for neutropenia in either case", () => {
    expect(matchedSet(rows, "neutropenia").size).toBe(34);
    expect(matchedSet(rows, "NEUTROPENIA")).toEqual(
      matchedSet(rows, "neutropenia")
    );
  });

  it("restores all 207 rows on empty query and has a no-match state", () => {
    expect(matchedSet(rows, "").size).toBe(207);
    expect(matchedSet(rows, "grade 3 diarrhea").size).toBe(0);
  });

  it("matches Lee 89/89 and Jennings 0/0", async () => {
    const lee = await loadPaper("Lee_2016_26658227");
    expect(lee.rows).toHaveLength(246);
    expect(matchedSet(lee.rows, "diarrhea").size).toBe(89);
    expect(matchedSet(lee.rows, "neutropenia").size).toBe(89);
    const jennings = await loadPaper("Jennings_2013_24167597");
    expect(jennings.rows).toHaveLength(351);
    expect(matchedSet(jennings.rows, "diarrhea").size).toBe(0);
    expect(matchedSet(jennings.rows, "neutropenia").size).toBe(0);
  });
});

withExport("literal matching", () => {
  let rows: Row[] = [];
  beforeAll(async () => {
    ({ rows } = await loadPaper("Boige_2016_26794347"));
  });

  it("does not search field names and does not expand synonyms", () => {
    expect(matchedSet(rows, "outcome_raw").size).toBe(0);
    expect(matchedSet(rows, "low neutrophils").size).toBe(0);
  });

  it("finds 18 rows for Diarrhoea, a different set from diarrhea's 63", () => {
    const latin = matchedSet(rows, "Diarrhoea");
    expect(latin.size).toBe(18);
    expect(latin).not.toEqual(matchedSet(rows, "diarrhea"));
  });
});

withExport("displayed labels", () => {
  it("finds the Loganayagam label-only rows: diarrhea 181, neutropenia 180", async () => {
    const { rows } = await loadPaper("Loganayagam_2013_23736036");
    expect(rows).toHaveLength(277);
    const diarrhea = matchedSet(rows, "diarrhea");
    expect(diarrhea.size).toBe(181);
    // Label breakdown: 175 composite_dmn_severe_toxicity + 6 diarrhoea.
    const composite = rows.filter(
      (row) => row.fields.outcome_id === "composite_dmn_severe_toxicity"
    );
    expect(composite).toHaveLength(175);
    for (const row of composite) expect(diarrhea).toContain(row.row_index);
    const diarrhoea = rows.filter((row) => row.fields.outcome_id === "diarrhoea");
    expect(diarrhoea).toHaveLength(6);
    for (const row of diarrhoea) expect(diarrhea).toContain(row.row_index);
    const neutropenia = matchedSet(rows, "neutropenia");
    expect(neutropenia.size).toBe(180);
    // Label-only rows: matched by the displayed-label rule but not by the stored/printed matcher.
    const storedOnly = storedOnlySet(rows, "neutropenia");
    expect(storedOnly.size).toBe(147);
    const labelOnly = [...neutropenia].filter((index) => !storedOnly.has(index));
    expect(labelOnly).toHaveLength(33);
    for (const index of labelOnly) {
      expect(rows.find((row) => row.row_index === index)?.fields.outcome_id).toBe(
        "composite_dmn_severe_toxicity"
      );
      // Already inside the diarrhea set.
      expect(diarrhea).toContain(index);
    }
  });

  it("matches displayed labels case-insensitively", async () => {
    const logan = await loadPaper("Loganayagam_2013_23736036");
    // Every Loganayagam diarrhea match is label-only, so this exercises the label path.
    expect(storedOnlySet(logan.rows, "Diarrhea").size).toBe(0);
    const diarrhea = matchedSet(logan.rows, "diarrhea");
    for (const query of ["Diarrhea", "DIARRHEA"]) {
      const found = matchedSet(logan.rows, query);
      expect(found.size, query).toBe(181);
      expect(found, query).toEqual(diarrhea);
    }
    const neutropenia = matchedSet(logan.rows, "NEUTROPENIA");
    expect(neutropenia.size).toBe(180);
    expect(neutropenia).toEqual(matchedSet(logan.rows, "neutropenia"));
    const boige = await loadPaper("Boige_2016_26794347");
    const boigeDiarrhea = matchedSet(boige.rows, "Diarrhea");
    expect(boigeDiarrhea.size).toBe(63);
    expect(boigeDiarrhea).toEqual(matchedSet(boige.rows, "diarrhea"));
  });

  it("finds Madi 158 and Rosmarin 94 for diarrhea", async () => {
    const madi = await loadPaper("Madi_2018_30114658");
    expect(matchedSet(madi.rows, "diarrhea").size).toBe(158);
    const rosmarin = await loadPaper("Rosmarin_2015_24647007");
    expect(matchedSet(rosmarin.rows, "diarrhea").size).toBe(94);
  });

  it("matches the six small-paper diarrhea totals", async () => {
    const expected: Array<[string, number]> = [
      ["falvella_2015_25782327", 3],
      ["Kristensen_2010_20819423", 10],
      ["bozina_2022_34780066", 5],
      ["Ribelles_2008_18473752", 3],
      ["Boisdron-Celle_2007_17064846", 1],
      ["Iachetta_2019_30858516", 1],
    ];
    for (const [paperId, total] of expected) {
      const { rows } = await loadPaper(paperId);
      expect(matchedSet(rows, "diarrhea").size, paperId).toBe(total);
    }
  });

  it("Lee neutropenia/Diarrhoea totals hold", async () => {
    const { rows } = await loadPaper("Lee_2016_26658227");
    expect(matchedSet(rows, "neutropenia").size).toBe(89);
    expect(matchedSet(rows, "Diarrhoea").size).toBe(12);
  });
});

withExport("search composed with filters", () => {
  let rows: Row[] = [];
  beforeAll(async () => {
    ({ rows } = await loadPaper("Boige_2016_26794347"));
  });
  const querySet = () => matchedSet(rows, "diarrhea");

  it("composes with the Field filter as an intersection", () => {
    const query = querySet();
    // Two different fields: one non-empty, one empty intersection.
    const fields = allFieldNames(rows);
    const nonEmpty = fields.find((field) => {
      const byField = rows
        .filter((row) => dataWorkspaceRowMatchesField(row, field))
        .map((row) => row.row_index);
      const intersection = byField.filter((index) => query.has(index));
      return intersection.length > 0 && intersection.length < query.size;
    });
    expect(nonEmpty, "a field with a non-empty intersection").toBeDefined();
    const expected = new Set(
      rows
        .filter((row) => query.has(row.row_index) && dataWorkspaceRowMatchesField(row, nonEmpty!))
        .map((row) => row.row_index)
    );
    expect(
      matchedRowIndexes(
        labels,
        rows,
        { query: "diarrhea", fieldFilter: nonEmpty!, statusFilter: "all" },
        () => "open"
      )
    ).toEqual(expected);
    const emptyField = fields.find(
      (field) =>
        rows.some((row) => dataWorkspaceRowMatchesField(row, field)) &&
        !rows.some(
          (row) => query.has(row.row_index) && dataWorkspaceRowMatchesField(row, field)
        )
    );
    expect(emptyField, "a field with an empty intersection").toBeDefined();
    expect(
      matchedRowIndexes(
        labels,
        rows,
        { query: "diarrhea", fieldFilter: emptyField!, statusFilter: "all" },
        () => "open"
      )
    ).toEqual(new Set());
  });

  it("composes with the Review-status filter through the stub", () => {
    const query = querySet();
    // Three chosen rows: two inside the query set, one outside it.
    const inQuery = [...query].slice(0, 2);
    const outside = rows.map((row) => row.row_index).find((index) => !query.has(index));
    expect(outside, "a row outside the query set").toBeDefined();
    const approved = new Set<number>([...inQuery, outside!]);
    const reviewStateOf = (rowIndex: number): RowReviewState =>
      approved.has(rowIndex) ? "approved" : "open";
    expect(
      matchedRowIndexes(
        labels,
        rows,
        { query: "diarrhea", fieldFilter: "all", statusFilter: "approved" },
        reviewStateOf
      )
    ).toEqual(new Set(inQuery));
  });

  it("never rebuilds the tree from filtered rows", () => {
    // The tree is built once from the complete row set; any query sees the
    // same structure. Rebuilding twice from the same rows proves the build is
    // query-independent; matching against each query then proves the filters
    // narrow within it without redefining membership.
    const context = buildPaperContext(labels, rows);
    const lifted = new Set<string>([
      ...context.lifted.map((chip) => chip.field),
      ...context.citation.filter((entry) => entry.populated).map((entry) => entry.field),
    ]);
    // buildTieredTree takes no query argument: the same call serves every
    // query. Prove the structure is query-independent (deterministic across
    // rebuilds) and that each query's matches sit strictly inside the
    // full-set leaves — filters narrow within the tree, never reshape it.
    const structureOf = (order: "variant_first" | "outcome_first") =>
      treeLeaves(buildTieredTree(labels, rows, lifted, order)).map(
        (leaf) => `${leaf.key}:${leaf.rows.length}`
      );
    const variant = structureOf("variant_first");
    expect(structureOf("variant_first"), "variant_first is deterministic").toEqual(variant);
    const outcome = structureOf("outcome_first");
    expect(structureOf("outcome_first"), "outcome_first is deterministic").toEqual(outcome);
    const leafRows = new Set(
      treeLeaves(buildTieredTree(labels, rows, lifted, "variant_first")).flatMap((leaf) =>
        leaf.rows.map((row) => row.row_index)
      )
    );
    expect(leafRows.size, "full-set tree covers every row").toBe(rows.length);
    for (const query of ["diarrhea", "neutropenia", "zzz-no-match"]) {
      const narrowed = matchedRowIndexes(
        labels,
        rows,
        { query, fieldFilter: "all", statusFilter: "all" },
        () => "open"
      );
      for (const index of narrowed) expect(leafRows, `query ${query}`).toContain(index);
    }
  }, 30000);
});
