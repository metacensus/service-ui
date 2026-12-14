import type { PaperRow } from "@/features/papers/data/papers";
import { Prop_Type, Vote_Position, type PropRecord, type VoteRecord } from "@metacensus/library-api";
import { describe, expect, it } from "vitest";
import { actionItems, dashboardStatements, questionOf, voteMeters } from "./model";

const prop = (id: string, type: Prop_Type, recorded = "2026-01-01", paperId?: string): PropRecord => ({
  id,
  authorId: "u1",
  type,
  recorded,
  topicId: "t1",
  description: `${id} text`,
  ...(paperId && { subject: { paperId } }),
});

const vote = (propId: string, removed?: string): VoteRecord =>
  ({ propId, topicId: "t1", userId: "7", position: Vote_Position.For, recorded: "2026-01-01", ...(removed && { removal: { userId: "7", recorded: removed } }) }) as VoteRecord;

const paper = (id: string) =>
  ({ id, topicId: "t1", publicationId: `pub-${id}`, recorded: "2026-01-01", publication: { id: `pub-${id}`, title: `Paper ${id}` } }) as PaperRow;

describe("questionOf", () => {
  it("finds the topic question among its props", () => {
    expect(questionOf([prop("s1", Prop_Type.Statement), prop("q", Prop_Type.TopicQuestion)])?.id).toBe("q");
  });

  it("is null for a topic with no question", () => {
    expect(questionOf([prop("s1", Prop_Type.Statement)])).toBeNull();
  });
});

describe("actionItems", () => {
  const props = [prop("q", Prop_Type.TopicQuestion), prop("s1", Prop_Type.Statement), prop("s2", Prop_Type.Statement)];
  const papers = [paper("p1"), paper("p2")];
  const screening = [
    prop("ta1", Prop_Type.PaperScreen, "2026-01-01", "p1"),
    prop("ft1", Prop_Type.PaperEligible, "2026-01-01", "p1"),
    prop("ta2", Prop_Type.PaperScreen, "2026-01-01", "p2"),
    prop("stray", Prop_Type.PaperScreen, "2026-01-01", "gone"),
  ];

  it("lists statements and screenings without my vote, each screening linking to its paper", () => {
    expect(actionItems("t1", props, [vote("s1"), vote("ta2")], papers, screening)).toEqual([
      {
        category: "Vote on consensus statements",
        items: [{ kind: "Statement", id: "s2", label: "s2 text", to: "/topics/t1/topic-consensus-statements" }],
      },
      {
        category: "Screen papers",
        items: [
          { kind: "Paper", id: "ta1", label: "Title and abstract: Paper p1", to: "/topics/t1/topic-papers/p1" },
          { kind: "Paper", id: "ft1", label: "Full text: Paper p1", to: "/topics/t1/topic-papers/p1" },
        ],
      },
    ]);
  });

  it("counts a removed vote as no vote", () => {
    const [statements] = actionItems("t1", props, [vote("s1", "2026-01-02"), vote("s2")], [], []);
    expect(statements.items.map((item) => item.id)).toEqual(["s1"]);
  });

  it("leaves out a category with nothing in it", () => {
    expect(actionItems("t1", props, [vote("s1"), vote("s2")], [], [])).toEqual([]);
  });
});

describe("dashboardStatements", () => {
  it("previews up to three statements, oldest first, skipping the question", () => {
    const rows = [
      prop("q", Prop_Type.TopicQuestion, "2026-01-01"),
      prop("s4", Prop_Type.Statement, "2026-01-05"),
      prop("s2", Prop_Type.Statement, "2026-01-03"),
      prop("s1", Prop_Type.Statement, "2026-01-02"),
      prop("s3", Prop_Type.Statement, "2026-01-04"),
    ];
    expect(dashboardStatements(rows).map((p) => p.id)).toEqual(["s1", "s2", "s3"]);
  });

  it("is empty for a topic with a question and no statements", () => {
    expect(dashboardStatements([prop("q", Prop_Type.TopicQuestion)])).toEqual([]);
  });
});

describe("voteMeters", () => {
  const cast = (position: Vote_Position, n: number) =>
    Array.from({ length: n }, () => ({ propId: "s1", position }) as VoteRecord);

  it("gives one meter per position, each out of the standing votes, and leaves withdrawn votes out", () => {
    const withdrawn = { ...cast(Vote_Position.For, 1)[0], removal: { userId: "u9", recorded: "2026-01-02T00:00:00Z" } };
    const votes = [...cast(Vote_Position.For, 18), ...cast(Vote_Position.Against, 9), ...cast(Vote_Position.Abstain, 4), withdrawn];
    expect(voteMeters(votes)).toEqual([
      { label: "For", value: 18, max: 31, valueText: "18 of 31 votes", tone: "positive" },
      { label: "Against", value: 9, max: 31, valueText: "9 of 31 votes", tone: "problem" },
      { label: "Abstain", value: 4, max: 31, valueText: "4 of 31 votes", tone: "neutral" },
    ]);
  });

  it("gives no meter when no vote stands", () => {
    expect(voteMeters([])).toEqual([]);
  });
});
