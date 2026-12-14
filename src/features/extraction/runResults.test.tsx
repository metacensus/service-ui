import { ApiError, type Result, type ResultSummary, type ReviewSet, type Run } from "@metacensus/library-api";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import resultJson from "./testdata/Result.json";
import resultListJson from "./testdata/ResultList.json";
import reviewSetJson from "./testdata/ReviewSet.json";
import runWideJson from "./testdata/ReviewSet-run-wide.json";
import runJson from "./testdata/Run.json";

const { useQuery } = vi.hoisted(() => ({ useQuery: vi.fn() }));
vi.mock("@tanstack/react-query", () => ({ useQuery }));

import { RunResults, RunResultsView } from "./RunResults";
import { latestResultsPaper, readRunResults, runEvidence, valueText, type RunReader } from "./runModel";

// library-api's golden examples at v0.34.0, `go/contract/testdata/run/`.
const run: Run = runJson as Run;
const result = resultJson as Result;
const summaries = resultListJson.items as ResultSummary[];
const paperId = result.paperId;
const sets = [reviewSetJson, runWideJson] as ReviewSet[];

const fakeReader = (runs: Run[] = [run]): RunReader => ({
  listResults: async (req) => summaries.filter((s) => !req.paperId || s.paperId === req.paperId),
  unsigned: {
    listRuns: async () => runs,
    getResult: async (req) => {
      if (req.resultId !== summaries[0].id) throw new Error(`unknown result ${req.resultId}`);
      return result;
    },
    listReviewSets: async () => sets,
  },
});

const ready = async (id = paperId) => (await readRunResults(fakeReader(), "t1", id))!;

describe("readRunResults", () => {
  it("reads the latest run, the paper's result, and the chosen items of the paper's set and of the run-wide set", async () => {
    const older = { ...run, id: "run-0", recorded: "2026-11-01T00:00:00Z" };
    const data = (await readRunResults(fakeReader([older, run]), "t1", paperId))!;
    expect(data.run.id).toBe(run.id);
    expect(data.result?.id).toBe(result.id);
    const selectedKeys = (set: ReviewSet) => set.reviewItems.filter((i) => i.selected).map((i) => i.key);
    expect(data.paperItems.map((i) => i.key)).toEqual(selectedKeys(reviewSetJson as ReviewSet));
    expect(data.runWideItems.map((i) => i.key)).toEqual(selectedKeys(runWideJson as ReviewSet));
  });

  it("holds no result for a paper the run did not read", async () => {
    expect((await ready("other")).result).toBeUndefined();
  });

  it("is undefined for a topic with no run", async () => {
    expect(await readRunResults(fakeReader([]), "t1", paperId)).toBeUndefined();
  });
});

describe("latestResultsPaper", () => {
  it("is the first paper the latest run holds a result for", async () => {
    expect(await latestResultsPaper(fakeReader(), "t1")).toBe(summaries[0].paperId);
  });

  it("is undefined for a topic with no run", async () => {
    expect(await latestResultsPaper(fakeReader([]), "t1")).toBeUndefined();
  });
});

describe("runEvidence", () => {
  it("links each cell to the places its evidence keys name", async () => {
    const data = await ready();
    const ev = runEvidence(data, { id: paperId, title: "A trial" });
    expect(ev.places.map((p) => p.id)).toEqual(result.evidence.map((e) => e.key));
    const cell = result.rows[0].cells.find((c) => c.evidenceKeys.length > 0)!;
    const subject = `cell:${result.rows[0].key}:${cell.field}`;
    expect(ev.links.filter((l) => l.subject === subject).map((l) => l.place)).toEqual(cell.evidenceKeys);
  });
});

describe("valueText", () => {
  it("says the quantity as printed, and a missing value's reason", () => {
    const quantity = result.rows[0].cells.find((c) => c.values[0].quantity)!.values[0];
    expect(valueText(quantity)).toContain(quantity.quantity!.asPrinted);
    expect(valueText({ kind: "Missing", text: "", number: "", flag: false, missing: "not_reported" } as never)).toBe(
      "Missing: not reported",
    );
  });
});

describe("RunResultsView", () => {
  it("lists the paper's rows with their values, and the paper's and the run's review sets as their own lists", async () => {
    const markup = renderToStaticMarkup(<RunResultsView data={await ready()} paperId={paperId} paperTitle="A trial" />);
    expect(markup).toContain(result.rows[0].entity);
    expect(markup).toMatch(/<h2[^>]*>Review set<\/h2>/);
    expect(markup).toMatch(/<h2[^>]*>Run-wide review set<\/h2>/);
    expect(markup).toContain("foil");
  });

  it("says the paper has no rows when the run has no result for it", async () => {
    const markup = renderToStaticMarkup(<RunResultsView data={await ready("other")} paperId="other" paperTitle="B" />);
    expect(markup).toContain("No rows for this paper");
  });
});

describe("RunResults", () => {
  beforeEach(() => vi.clearAllMocks());
  const view = () => renderToStaticMarkup(<RunResults topicId="t1" paperId={paperId} paperTitle="A trial" />);
  const failure = (status: number, code: string) =>
    new ApiError("GET", "/topic/t1/run", status, JSON.stringify({ error: "", code }));

  it.each([
    [501, "unimplemented"],
    [503, "unavailable"],
  ])("says run results are not available yet when the routes answer %i %s", (status, code) => {
    useQuery.mockReturnValue({ data: undefined, error: failure(status, code), isPending: false, refetch: vi.fn() });
    const markup = view();
    expect(markup).toContain("Run results are not available yet.");
    expect(markup).not.toContain("could not be loaded");
  });

  it("tells a non-member that only members can read the run results, with no retry offered", () => {
    useQuery.mockReturnValue({ data: undefined, error: failure(403, "not_member"), isPending: false, refetch: vi.fn() });
    const markup = view();
    expect(markup).toContain("Only this topic&#x27;s members can see its run results.");
    expect(markup).not.toContain("Try again");
  });

  it("leaves retrying to the app's default, which skips every 4xx", () => {
    useQuery.mockReturnValue({ data: undefined, error: null, isPending: true, refetch: vi.fn() });
    view();
    expect(useQuery.mock.calls[0][0]).not.toHaveProperty("retry");
  });

  it("reads a refusal by its code, not its status", () => {
    useQuery.mockReturnValue({ data: undefined, error: failure(503, "other"), isPending: false, refetch: vi.fn() });
    expect(view()).toContain("could not be loaded");
  });

  it("says the topic has no run", () => {
    useQuery.mockReturnValue({ data: undefined, error: null, isPending: false, refetch: vi.fn() });
    expect(view()).toContain("This topic has no run to show.");
  });
});
