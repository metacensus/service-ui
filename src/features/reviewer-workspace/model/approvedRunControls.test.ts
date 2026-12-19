import { describe, expect, it } from "vitest";
import { canSelectAll, canUnselectAll, removable, removeLabel, selectable, selectionSubject, viewFilter } from "./approvedRunControls";

const LISTED = ["a", "b", "c", "d"];
const REMOVED = new Map([["c", {}]]);

describe("the table's controls over the approved version", () => {
  it("takes the ticked papers still in, in list order, and ignores a removed one", () => {
    expect(removable(LISTED, new Set(["d", "c", "a"]), REMOVED)).toEqual(["a", "d"]);
  });

  it("ignores a tick the filter hides", () => {
    expect(removable(["a"], new Set(["a", "z"]), REMOVED)).toEqual(["a"]);
  });

  it("offers a tick only on a paper still in", () => {
    expect(selectable(LISTED, REMOVED)).toEqual(["a", "b", "d"]);
  });

  it("selects all while one selectable paper is unticked, and unselects while one is ticked", () => {
    const ids = selectable(LISTED, REMOVED);
    expect(canSelectAll(ids, new Set(["a"]))).toBe(true);
    expect(canSelectAll(ids, new Set(ids))).toBe(false);
    expect(canUnselectAll(ids, new Set())).toBe(false);
    expect(canUnselectAll(ids, new Set(["b"]))).toBe(true);
  });

  it("labels the removal by its count and the dialog by its subject", () => {
    expect(removeLabel(3)).toBe("Remove 3 from approved version");
    expect(selectionSubject(["Alpha 2001"])).toBe("Alpha 2001");
    expect(selectionSubject(["Alpha 2001", "Delta 2004"])).toBe("2 papers");
  });

  it("filters the table to the approved papers", () => {
    expect(viewFilter(LISTED, (id) => id, "approved", REMOVED)).toEqual(["a", "b", "d"]);
    expect(viewFilter(LISTED, (id) => id, "all", REMOVED)).toEqual(LISTED);
  });
});
