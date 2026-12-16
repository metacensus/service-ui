import { describe, expect, it } from "vitest";
import type { Row } from "../../types";
import type { TreeOrder } from "./fieldMap";
import { buildPaperTree, treeLeaves, type TreeNode } from "./groupedFindings";
import {
  classifySource,
  clickableResultFields,
  findingLevel,
  findingLevelOf,
  levelRank,
  MULTI_ROW_SPAN,
  orderByHighlight,
  type FindingLevel,
} from "./highlightOrder";

/** A row with the given populated result fields and provenance sources. */
function rowWith(
  fields: Record<string, unknown>,
  provenance: Record<string, { sources: unknown[] }>
): Row {
  return {
    row_index: 0,
    identity: {},
    fields,
    provenance: provenance as Row["provenance"],
  };
}

const rect = (y: number, h: number) => ({ x: 0.1, y, w: 0.5, h });
const source = (over: Record<string, unknown> = {}) => ({
  quote: "q",
  location: "tables/table_1.md",
  page: 3,
  resolution: "exact",
  highlight: [{ page: 3, rects: [rect(0.4, 0.01)] }],
  ...over,
});

describe("classifySource", () => {
  it("classifies a table_region source as table", () => {
    expect(classifySource(source({ resolution: "table_region" }))).toBe("table");
  });

  it("classifies a figure_region source as figure", () => {
    expect(classifySource(source({ resolution: "figure_region" }))).toBe("figure");
  });

  it("classifies page_only as page_only, even with rects", () => {
    expect(classifySource(source({ resolution: "page_only" }))).toBe("page_only");
  });

  it("classifies a sourceless field as none", () => {
    expect(classifySource(null)).toBe("none");
    expect(classifySource(undefined)).toBe("none");
    expect(
      classifySource(source({ resolution: "exact", highlight: [{ page: 3, rects: [] }] }))
    ).toBe("none");
  });

  it("classifies a partial_quote source as partial_sentence", () => {
    expect(
      classifySource(source({ resolution: "partial_quote", location: "sections/intro.md" }))
    ).toBe("partial_sentence");
  });

  it("classifies an exact in-tables one-row source as row", () => {
    expect(classifySource(source())).toBe("row");
  });

  it(`classifies an exact in-tables span over ${MULTI_ROW_SPAN} as multi_row`, () => {
    expect(
      classifySource(source({ highlight: [{ page: 3, rects: [rect(0.4, MULTI_ROW_SPAN + 0.01)] }] }))
    ).toBe("multi_row");
  });

  it("classifies an exact in-tables source on two pages as multi_row", () => {
    expect(
      classifySource(
        source({
          highlight: [
            { page: 3, rects: [rect(0.4, 0.01)] },
            { page: 4, rects: [rect(0.4, 0.01)] },
          ],
        })
      )
    ).toBe("multi_row");
  });

  it("classifies an exact in-figures source as caption", () => {
    expect(classifySource(source({ location: "figures/fig_1.md" }))).toBe("caption");
  });

  it("classifies an exact in-sections source as sentence", () => {
    expect(classifySource(source({ location: "sections/results.md" }))).toBe("sentence");
  });

  it("classifies an unknown resolution as other:<resolution>", () => {
    expect(classifySource(source({ resolution: "fuzzy_match" }))).toBe("other:fuzzy_match");
  });
});

describe("findingLevel", () => {
  it("is other with no kinds", () => {
    expect(findingLevel([])).toBe("other");
  });

  it("is table when any kind is table or figure", () => {
    expect(findingLevel(["row", "table"])).toBe("table");
    expect(findingLevel(["sentence", "figure"])).toBe("table");
  });

  it("is row when every kind is rowish", () => {
    expect(findingLevel(["row", "sentence", "caption", "partial_sentence"])).toBe("row");
  });

  it("is other when no table box but some field is page_only, multi_row or none", () => {
    expect(findingLevel(["row", "page_only"])).toBe("other");
    expect(findingLevel(["row", "multi_row"])).toBe("other");
    expect(findingLevel(["row", "none"])).toBe("other");
  });
});

describe("findingLevelOf", () => {
  it("uses sources[0] of the populated clickable result fields", () => {
    const row = rowWith({ effect_size: 1.5, p_value: 0.01 }, {
      effect_size: { sources: [source()] },
      p_value: { sources: [source({ resolution: "table_region" })] },
    });
    expect(clickableResultFields(row)).toEqual(["effect_size", "p_value"]);
    expect(findingLevelOf(row)).toBe("table");
  });

  it("is other when the finding has no result fields", () => {
    expect(findingLevelOf(rowWith({ outcome_raw: "x" }, {}))).toBe("other");
  });
});

describe("levelRank", () => {
  it("ranks row 0, other 1, table 2", () => {
    expect(levelRank("row")).toBe(0);
    expect(levelRank("other")).toBe(1);
    expect(levelRank("table")).toBe(2);
  });
});

function fakeNode(over: Partial<TreeNode> & { rows: Row[]; children?: TreeNode[] }): TreeNode {
  return {
    key: "k",
    depth: 0,
    field: null,
    tier: null,
    valueText: "",
    populated: true,
    path: [],
    lifted: [],
    liftedOverflow: [],
    split: null,
    projection: null,
    children: [],
    ...over,
  };
}

const SOURCE_OF = { row: source(), table: source({ resolution: "table_region" }), other: source({ resolution: "page_only" }) };
const rowAt = (level: FindingLevel) => rowWith({ effect_size: 1 }, { effect_size: { sources: [SOURCE_OF[level]] } });

describe("orderByHighlight", () => {
  it("sorts findings-table rows stably by rank", () => {
    const before = [rowAt("table"), rowAt("other"), rowAt("row"), rowAt("other")];
    const node = fakeNode({ rows: before, projection: {} as NonNullable<TreeNode["projection"]> });
    const after = orderByHighlight(node).rows;
    expect(after.map((row) => findingLevelOf(row))).toEqual(["row", "other", "other", "table"]);
    expect(after[1]).toBe(before[1]);
    expect(after[2]).toBe(before[3]);
  });

  it("keeps sibling branches in the given order, equal counts included, whatever their row-level shares", () => {
    const levels: FindingLevel[][] = [["table", "table"], ["table"], ["row"]];
    const root = fakeNode({
      rows: [],
      children: levels.map((group, i) => fakeNode({ key: `child-${i}`, rows: group.map((level) => rowAt(level)) })),
    });
    // Shares 0, 0, 1: the equal-count pair child-1, child-2 still keeps its order.
    expect(orderByHighlight(root).children.map((child) => child.key)).toEqual(["child-0", "child-1", "child-2"]);
  });

  it("never mutates the input tree", () => {
    const rows = [rowAt("table"), rowAt("row")];
    const leaf = fakeNode({ key: "leaf", rows, projection: {} as NonNullable<TreeNode["projection"]> });
    const children = [leaf];
    const reordered = orderByHighlight(fakeNode({ rows: [], children }));
    expect(reordered.children[0].rows).toEqual([rows[1], rows[0]]);
    expect(leaf.rows).toBe(rows);
    expect(rows.map((row) => findingLevelOf(row))).toEqual(["table", "row"]);
    expect(children).toEqual([leaf]);
  });
});
