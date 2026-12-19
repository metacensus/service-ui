import type { Result, ResultRow } from "@metacensus/library-api";
import { describe, expect, it } from "vitest";
import { locateCell } from "./cells";

const row = (key: string, parentKey = ""): ResultRow => ({ entity: "E", key, parentKey, cells: [] });
const result = (paperId: string, rows: ResultRow[]): Result => ({ id: `res-${paperId}`, paperId, evidence: [], rows }) as unknown as Result;

const RESULTS = [
  result("p1", [row("study"), row("arm-a", "study"), row("arm-b", "study")]),
  result("p2", [row("study2"), row("arm-c", "study2")]),
];

describe("locating a cited cell", () => {
  it("is the finding for a row without children", () => {
    expect(locateCell(RESULTS, { rowId: "arm-b", field: "n" })).toEqual({ paperId: "p1", rowIndex: 1, field: "n" });
    expect(locateCell(RESULTS, { rowId: "arm-c", field: "n" })).toEqual({ paperId: "p2", rowIndex: 0, field: "n" });
  });

  it("is the first finding beneath a row that has children", () => {
    expect(locateCell(RESULTS, { rowId: "study", field: "design" })).toEqual({ paperId: "p1", rowIndex: 0, field: "design" });
  });

  it("is nothing for a row no result holds", () => {
    expect(locateCell(RESULTS, { rowId: "gone", field: "n" })).toBeNull();
  });

  it("ends on a malformed cycle", () => {
    expect(locateCell([result("p3", [row("a", "b"), row("b", "a")])], { rowId: "z", field: "n" })).toBeNull();
  });
});
