import { describe, expect, it } from "vitest";
import { Provenance_Act, Value_Kind, type Judgment } from "@metacensus/library-api";
import { judgedState, judgmentRequest, latestJudgments } from "./judgments";

const judgment = (id: string, userId: string, itemKey: string, act: Provenance_Act): Judgment => ({
  id,
  recorded: "2026-12-14T17:02:11.204518Z",
  topicId: "topc:1",
  runId: "run:1",
  userId,
  itemKey,
  contentSha256: "sha256:00",
  acts: [{ producer: { userId, runId: "", role: "", tool: "" }, act, method: "read", note: "" }],
  corrected: [],
});

const history = [
  judgment("j1", "user:a", "item:1", Provenance_Act.Confirmed),
  judgment("j2", "user:b", "item:1", Provenance_Act.Rejected),
  judgment("j3", "user:a", "item:1", Provenance_Act.Corrected),
  judgment("j4", "user:a", "item:2", Provenance_Act.Confirmed),
];

describe("latestJudgments", () => {
  it("keeps each member's latest judgment on each item, in recorded order", () => {
    expect(latestJudgments(history).map((j) => j.id)).toEqual(["j2", "j3", "j4"]);
  });
});

describe("judgedState", () => {
  it("is the member's own latest judgment with a member", () => {
    expect(judgedState(history, "item:1", "user:a")).toBe("corrected");
    expect(judgedState(history, "item:1", "user:b")).toBe("rejected");
  });

  it("is the latest by any member without one", () => {
    expect(judgedState(history, "item:1")).toBe("corrected");
    expect(judgedState(history, "item:2")).toBe("confirmed");
  });

  it("is open for an item the member has not judged", () => {
    expect(judgedState(history, "item:2", "user:b")).toBe("open");
    expect(judgedState([], "item:1")).toBe("open");
  });
});

describe("judgmentRequest", () => {
  it("records one read act by the member, the reason as its note", () => {
    expect(judgmentRequest("topc:1", "run:1", "user:a", { itemKey: "item:1", act: "rejected", note: "Not in the paper" })).toEqual({
      topicId: "topc:1",
      runId: "run:1",
      itemKey: "item:1",
      acts: [
        {
          producer: { userId: "user:a", runId: "", role: "", tool: "" },
          act: Provenance_Act.Rejected,
          method: "read",
          note: "Not in the paper",
        },
      ],
      corrected: [],
    });
  });

  it("carries the corrected value only for a correction", () => {
    const corrected = { kind: Value_Kind.Text, text: "Cohort", number: "", flag: false, missing: "" };
    expect(judgmentRequest("topc:1", "run:1", "user:a", { itemKey: "item:1", act: "corrected", corrected }).corrected).toEqual([corrected]);
    expect(judgmentRequest("topc:1", "run:1", "user:a", { itemKey: "item:1", act: "confirmed" }).corrected).toEqual([]);
  });
});
