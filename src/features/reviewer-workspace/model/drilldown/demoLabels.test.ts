import { describe, expect, it } from "vitest";
import { orderFeatured } from "./demoLabels";

describe("orderFeatured", () => {
  it("lists featured papers first, in order; the rest keep theirs", () => {
    const papers = ["paper-a", "paper-c", "paper-d", "paper-b"].map((paper_id) => ({ paper_id }));
    expect(orderFeatured(papers, ["paper-b", "paper-c"]).map((paper) => paper.paper_id)).toEqual([
      "paper-b",
      "paper-c",
      "paper-a",
      "paper-d",
    ]);
  });
});
