import { ApiError, type PropRecord, Prop_Type, Vote_Position, type VoteRecord } from "@metacensus/library-api";
import { describe, expect, it } from "vitest";
import { byPaper, proposeError, stageOf, tallyLine } from "./screening";

const prop = (id: string, type: Prop_Type, paperId?: string): PropRecord => ({
  id,
  topicId: "t1",
  type,
  description: "",
  authorId: "u1",
  ...(paperId && { subject: { paperId } }),
});

const vote = (propId: string, position: Vote_Position): VoteRecord => ({
  topicId: "t1",
  propId,
  userId: "u1",
  position,
  explanation: "",
  citations: [],
});

describe("stageOf", () => {
  it("is the furthest screening proposed on the paper", () => {
    expect(stageOf([])).toBe("Abstracts Gathered");
    expect(stageOf([prop("a", Prop_Type.PaperScreen)])).toBe("Screening");
    expect(stageOf([prop("b", Prop_Type.PaperEligible), prop("a", Prop_Type.PaperScreen)])).toBe("Eligibility");
  });
});

describe("byPaper", () => {
  it("groups props by the paper they are about, and drops props about none", () => {
    const papers = byPaper([
      prop("a", Prop_Type.PaperScreen, "p1"),
      prop("b", Prop_Type.PaperEligible, "p1"),
      prop("c", Prop_Type.PaperScreen, "p2"),
      prop("d", Prop_Type.PaperScreen),
    ]);

    expect([...papers].map(([paperId, props]) => [paperId, props.map(({ id }) => id)])).toEqual([
      ["p1", ["a", "b"]],
      ["p2", ["c"]],
    ]);
  });
});

describe("tallyLine", () => {
  it("counts one prop's votes by position", () => {
    const votes = [
      vote("a", Vote_Position.For),
      vote("a", Vote_Position.For),
      vote("a", Vote_Position.Abstain),
      vote("b", Vote_Position.Against),
    ];

    expect(tallyLine(votes, "a")).toBe("For 2 · Against 0 · Abstain 1");
  });
});

describe("proposeError", () => {
  it("says a 422 means the paper is not the topic's, and any other failure as itself", () => {
    expect(proposeError(new ApiError("POST", "/topic/t1/prop", 422, ""))).toBe("This paper isn't part of this topic.");
    expect(proposeError(new Error("offline"))).toBe("The screening was not proposed: offline");
  });
});
