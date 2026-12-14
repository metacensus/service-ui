import { Prop_Type, type PropRecord } from "@metacensus/library-api";
import { describe, expect, it } from "vitest";
import type { Paper, PaperStatus } from "../../../types/Paper";
import { actionItems, dashboardStatements, questionOf } from "./model";

const prop = (id: string, type: Prop_Type, recorded = "2026-01-01"): PropRecord => ({
  id,
  authorId: "u1",
  type,
  recorded,
  topicId: "t1",
  description: `${id} text`,
});

const paper = (id: number, status: PaperStatus, voters: number[] = []) =>
  ({
    id,
    title: `Paper ${id}`,
    status,
    paperApprovalsRejections: voters.map((voter) => ({ approval: true, user: { id: voter } })),
  }) as Paper;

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

  it("lists statements without my vote, papers awaiting my inclusion vote, and papers in review", () => {
    const papers = [
      paper(1, "Pending Approval"),
      paper(2, "Pending Approval", [7]),
      paper(3, "Pending Review"),
      paper(4, "Being Reviewed"),
      paper(5, "Accepted"),
    ];
    expect(actionItems(props, ["s1"], papers, "7")).toEqual([
      { category: "Vote on consensus statements", items: [{ kind: "Statement", id: "s2", label: "s2 text" }] },
      { category: "Vote on paper inclusions", items: [{ kind: "Paper", id: "1", label: "Paper 1" }] },
      {
        category: "Review data extractions",
        items: [
          { kind: "Paper", id: "3", label: "Paper 3" },
          { kind: "Paper", id: "4", label: "Paper 4" },
        ],
      },
    ]);
  });

  it("leaves out a category with nothing in it", () => {
    expect(actionItems(props, ["s1", "s2"], [], "7")).toEqual([]);
  });

  it("is empty while the user is unknown", () => {
    expect(actionItems(props, [], [paper(3, "Pending Review")], undefined)).toEqual([]);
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
