import { describe, expect, it } from "vitest";
import type { ReviewUnit } from "../types";
import { computeUnitProgress } from "./unitProgress";

const unit: ReviewUnit = {
  id: "unit-1",
  kind: "read_item",
  tier: 1,
  gate_blocking: true,
  title: "Review critical values",
  why: "These values affect the analysis.",
  paper_id: "paper-1",
  members: [
    { row_index: 0, field: "outcome" },
    { row_index: 1, field: "outcome" },
  ],
  member_count: 2,
  suggested_action: "read_each",
};

describe("computeUnitProgress", () => {
  it("clears every member once the item is approved or corrected", () => {
    expect(computeUnitProgress(unit, "approved")).toEqual({ cleared: true, clearedMembers: 2 });
    expect(computeUnitProgress(unit, "corrected")).toEqual({ cleared: true, clearedMembers: 2 });
  });

  it("clears none while the item is open or flagged", () => {
    expect(computeUnitProgress(unit, "open")).toEqual({ cleared: false, clearedMembers: 0 });
    expect(computeUnitProgress(unit, "flagged")).toEqual({ cleared: false, clearedMembers: 0 });
  });
});
