import type { RunReader } from "./runApi/client";
import {
  ResultEvidence_Kind,
  RunPaper_Outcome,
  Value_Kind,
  type Result,
  type ReviewSet,
  type Run,
  type Value,
} from "./runApi/run";

const value = (v: Partial<Value>): Value => ({
  kind: Value_Kind.Text,
  text: "",
  number: "",
  flag: false,
  missing: "",
  ...v,
});

export const run: Run = {
  id: "run-1",
  recorded: "2026-12-01T00:00:00Z",
  topicId: "t1",
  userId: "u1",
  name: "pi-v3-r1",
  engine: { name: "comparanda-dev", version: "3", sourceSha256: "", modified: false },
  roles: [],
  papers: [
    { paperId: "p1", publicationFileId: "", inputSha256: "sha256:" + "a".repeat(64), outcome: RunPaper_Outcome.Extracted, reason: "" },
  ],
  pins: [],
  frames: [],
};

export const result: Result = {
  id: "res-1",
  topicId: "t1",
  runId: "run-1",
  paperId: "p1",
  schemaVersion: "v1",
  evidence: [
    { key: "a1", kind: ResultEvidence_Kind.Quote, ref: "", at: "Methods", text: "We enrolled 120 adults." },
    { key: "a2", kind: ResultEvidence_Kind.Table, ref: "Table 2", at: "row 3", text: "Mean age 54" },
  ],
  rows: [
    {
      entity: "Study",
      key: "s1",
      parentKey: "",
      cells: [
        { field: "Design", values: [value({ text: "Randomised trial" })], evidenceKeys: ["a1"] },
        { field: "Sample size", values: [value({ kind: Value_Kind.Number, number: "120" })], evidenceKeys: ["a1", "a2"] },
      ],
    },
    {
      entity: "Arm",
      key: "s1/arm1",
      parentKey: "s1",
      cells: [{ field: "Blinded", values: [value({ kind: Value_Kind.Missing, missing: "not_reported" })], evidenceKeys: [] }],
    },
  ],
};

export const reviewSet: ReviewSet = {
  id: "rs-1",
  topicId: "t1",
  runId: "run-1",
  reviewItems: [
    { key: '["value","n"]', kind: "value", paperId: "p1", contentSha256: "", mandatory: true, tier: "", seconds: 30, summary: "Sample size is 120", evidenceKeys: ["a1"], covers: [] },
    { key: '["rule","r"]', kind: "rule", paperId: "", contentSha256: "", mandatory: false, tier: "major", seconds: 0, summary: "Adults only", evidenceKeys: [], covers: [] },
    { key: '["value","other"]', kind: "value", paperId: "p2", contentSha256: "", mandatory: false, tier: "", seconds: 0, summary: "Another paper's item", evidenceKeys: [], covers: [] },
  ],
};

/** A fake run reader serving one run, one paper's result and one review set. */
export const fakeReader = (runs: Run[] = [run]): RunReader => ({
  listRuns: async () => runs,
  listResults: async (req) => (req.paperId === "p1" ? [result] : []),
  listReviewSets: async () => [reviewSet],
});
