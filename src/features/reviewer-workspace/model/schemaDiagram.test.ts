import { describe, expect, it } from "vitest";
import {
  buildDiagramSections,
  buildFieldStatsView,
  formatFillRate,
  OTHER_FIELDS,
  withOtherFields,
  type SchemaDiagramGroup,
  type SchemaDiagramNode,
} from "./schemaDiagram";
import type {
  SchemaExplorerModel,
  SchemaFieldView,
} from "./schemaView";

function fieldView(name: string, overrides = {}): SchemaFieldView {
  return {
    name,
    fillRate: 0.5,
    field: {
      type: "string",
      papers_populating: 10,
      distinct_values: 3,
      top_values: [],
      ...overrides,
    },
  } as unknown as SchemaFieldView;
}

const modelWith = (names: string[]) =>
  ({
    fields: names.map((name) => fieldView(name)),
  }) as unknown as SchemaExplorerModel;

const fieldNames = (nodes: SchemaDiagramNode[]) =>
  nodes.flatMap((n) => (n.kind === "field" ? [n.view.name] : []));

const batch: SchemaDiagramGroup = {
  name: "batch",
  fields: ["material", "family"],
  vocabularies: ["batch.material"],
  labels: [
    { vocabulary: "batch.material", id: "clay", label: "Clay" },
    { vocabulary: "batch.material", id: "glass", label: "Glass" },
  ],
};

describe("diagram sections", () => {
  it("holds one label node per entry of the group's vocabularies, before its fields", () => {
    const sections = buildDiagramSections(modelWith(["material", "family"]), batch);
    expect(sections.map((s) => s.title)).toEqual(["Standardized labels", "Schema fields"]);
    expect(sections[0].nodes).toEqual([
      { kind: "label", key: "batch.material:clay", vocabulary: "batch.material", id: "clay", label: "Clay" },
      { kind: "label", key: "batch.material:glass", vocabulary: "batch.material", id: "glass", label: "Glass" },
    ]);
    expect(fieldNames(sections[1].nodes)).toEqual(["material", "family"]);
  });

  it("lists the labels under one part per vocabulary the group's fields hold, with its entry count", () => {
    const group = {
      ...batch,
      vocabularies: ["batch.material", "batch.grade", "batch.additive"],
      labels: [
        ...batch.labels,
        { vocabulary: "batch.grade", id: "low", label: "Low" },
      ],
    };
    const sections = buildDiagramSections(modelWith([]), group);
    expect(sections[0].parts?.map((p) => [p.title, p.nodes.map((n) => n.key)])).toEqual([
      ["batch.material · 2 entries", ["batch.material:clay", "batch.material:glass"]],
      ["batch.grade · 1 entry", ["batch.grade:low"]],
      ["batch.additive · no entries", []],
    ]);
    expect(sections[0].nodes).toHaveLength(3);
  });

  it("skips fields absent from the summary", () => {
    const sections = buildDiagramSections(modelWith(["family"]), batch);
    expect(fieldNames(sections[1].nodes)).toEqual(["family"]);
  });

  it("names every vocabulary the group's fields hold, each with no entries when the run serves none", () => {
    const sections = buildDiagramSections(modelWith(["material"]), {
      ...batch,
      vocabularies: ["batch.material", "batch.grade"],
      labels: [],
    });
    expect(sections.map((s) => s.title)).toEqual(["Standardized labels", "Schema fields"]);
    expect(sections[0].parts?.map((p) => p.title)).toEqual([
      "batch.material · no entries",
      "batch.grade · no entries",
    ]);
  });

  it("claims nothing for a group whose fields name no vocabulary", () => {
    const group = { name: "trial", fields: ["phase"], vocabularies: [], labels: [] };
    expect(buildDiagramSections(modelWith(["phase"]), group).map((s) => s.title)).toEqual(["Schema fields"]);
  });

  it("leaves out a section with no nodes", () => {
    const group = { name: "trial", fields: ["phase"], vocabularies: [], labels: [] };
    expect(buildDiagramSections(modelWith([]), group)).toEqual([]);
  });
});

describe("other schema fields", () => {
  it("gathers the summary's fields no group of the run holds", () => {
    const groups = withOtherFields([batch], modelWith(["material", "note"]));
    expect(groups.map((g) => g.name)).toEqual(["batch", OTHER_FIELDS]);
    expect(groups[1].fields).toEqual(["note"]);
  });

  it("adds nothing when every field has a group", () => {
    expect(withOtherFields([batch], modelWith(["material"]))).toEqual([batch]);
  });

  it("holds every field when the run has no groups", () => {
    expect(withOtherFields([], modelWith(["note"]))).toEqual([
      { name: OTHER_FIELDS, fields: ["note"], vocabularies: [], labels: [] },
    ]);
  });
});

describe("fill-rate formatting", () => {
  it("formats whole percent, sub-one-percent and full", () => {
    expect(formatFillRate(0.5476)).toBe("55%");
    expect(formatFillRate(0.003)).toBe("<1%");
    expect(formatFillRate(1)).toBe("100%");
  });
});

describe("stats helpers", () => {
  it("caps top values at 5", () => {
    const values = Array.from({ length: 8 }, (_, i) => ({
      value: `v${i}`,
      count: 8 - i,
    }));
    expect(
      buildFieldStatsView(fieldView("x", { top_values: values }), 43).topValues
    ).toHaveLength(5);
  });

  it("builds the stats view in the run's units", () => {
    const view = fieldView("n_events", {
      type: "integer",
      papers_populating: 43,
      distinct_values: 572,
      top_values: [
        { value: "0", count: 1124 },
        { value: "1", count: 879 },
      ],
    });
    view.fillRate = 0.5476;
    const stats = buildFieldStatsView(view, 43);
    expect(stats.fillRate).toBe("55%");
    expect(stats.papersPopulating).toBe("43 of 43");
    expect(stats.topValues[0]).toEqual({
      value: "0",
      formattedCount: "1,124",
    });
  });
});
