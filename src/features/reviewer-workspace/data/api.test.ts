import type { PaperRecord, ResultSummary, Run, Vocabulary } from "@metacensus/library-api";
import { describe, expect, it, vi } from "vitest";
import { fetchSchemaIndex, labelsOf, manifestOf, type ReviewReader } from "./api";

const run = {
  id: "run-1",
  recorded: "2026-01-02T00:00:00Z",
  topicId: "topic-1",
  papers: [],
  frames: [
    {
      version: "v1",
      sha256: "",
      entities: [
        {
          name: "group",
          parent: "",
          key: [],
          fields: [{ name: "colour_id", vocabulary: "colours" }, { name: "size" }],
        },
      ],
    },
  ],
} as unknown as Run;

const summaries: ResultSummary[] = [{ id: "result-a", paperId: "paper-a", schemaVersion: "v1", rows: 3 }];
const papers = [{ id: "paper-a", publication: { title: "Paper A" } }] as unknown as PaperRecord[];

describe("manifestOf", () => {
  it("lists each paper with a result, by its publication's title", () => {
    const manifest = manifestOf(run, summaries, papers);
    expect(manifest.run_id).toBe("run-1");
    expect(manifest.schema_version).toBe("v1");
    expect(manifest.papers).toEqual([
      expect.objectContaining({ paper_id: "paper-a", title: "Paper A", row_count: 3, pdf_available: false }),
    ]);
  });

  it("names a paper without a record by its id", () => {
    expect(manifestOf(run, summaries, []).papers[0].title).toBe("paper-a");
  });
});

describe("labelsOf", () => {
  it("labels a field's ids from the vocabulary its frame names", () => {
    const colours = { name: "colours", entries: [{ id: "red", label: "Red" }] } as unknown as Vocabulary;
    expect(labelsOf(run, [colours]).id_labels).toEqual({ colour_id: { red: "Red" } });
  });
});

describe("the reads", () => {
  const reader = (): ReviewReader => ({
    listResults: vi.fn(async () => summaries),
    listPapers: vi.fn(async () => papers),
    unsigned: {
      listRuns: vi.fn(async () => [run]),
      listVocabularies: vi.fn(async () => []),
    },
  });

  it("indexes every paper of the run", async () => {
    const index = await fetchSchemaIndex("topic-1", "run-1", reader());
    expect(index.papers.map((p) => [p.paper_id, p.title, p.row_count])).toEqual([["paper-a", "Paper A", 3]]);
  });

  it("rejects a run the topic does not hold", async () => {
    await expect(fetchSchemaIndex("topic-1", "run-2", reader())).rejects.toThrow("No run run-2");
  });
});
