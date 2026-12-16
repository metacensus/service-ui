import { describe, expect, it } from "vitest";
import { Provenance_Act } from "@metacensus/library-api";
import { fixtureIndex, judgment, T1, T2 } from "./__fixtures__/reviewTaskFixtures";
import { cellReviewStates, reviewState } from "./rowStatus";

describe("review states from judgments", () => {
  it("names a confirmation approved and a rejection flagged, by any member or the member's own", () => {
    const judgments = [
      judgment(T1.item_key, Provenance_Act.Confirmed, "u1"),
      judgment(T1.item_key, Provenance_Act.Rejected, "u2", "2026-07-14T00:00:00Z"),
    ];
    const itemKey = judgments[0].itemKey;
    expect(reviewState(judgments, itemKey)).toBe("flagged");
    expect(reviewState(judgments, itemKey, "u1")).toBe("approved");
    expect(reviewState(judgments, itemKey, "u3")).toBe("open");
  });

  it("puts a Data cell in the state of the latest judgment on the items covering it", () => {
    const p1 = fixtureIndex().papers[0];
    // T1 covers rows 0 and 1 of "a" and row 2 of "b"; T2 covers row 0 of "b".
    const states = cellReviewStates(p1, [
      judgment(T2.item_key, Provenance_Act.Corrected),
      judgment(T1.item_key, Provenance_Act.Rejected),
    ]);
    expect([states(0, "a"), states(2, "b"), states(0, "b"), states(3, "c")]).toEqual([
      "flagged",
      "flagged",
      "corrected",
      "open",
    ]);
    expect(cellReviewStates(undefined, [judgment(T1.item_key)])(0, "a")).toBe("open");
  });
});
