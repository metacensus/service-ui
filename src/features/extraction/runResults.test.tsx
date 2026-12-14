import { ApiError, type Result, type ResultSummary, type ReviewSet, type Run } from "@metacensus/library-api";
import { Excerpt } from "@metacensus/library-ui";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import resultJson from "./testdata/Result.json";
import resultListJson from "./testdata/ResultList.json";
import reviewSetJson from "./testdata/ReviewSet.json";
import runWideJson from "./testdata/ReviewSet-run-wide.json";
import runJson from "./testdata/Run.json";

const { useQuery } = vi.hoisted(() => ({ useQuery: vi.fn() }));
vi.mock("@tanstack/react-query", () => ({ useQuery, queryOptions: (o: unknown) => o }));
vi.mock("@/lib/next-navigation-compat", () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock("@/features/papers", () => ({ papersQuery: () => ({}) }));

import { RunResults, RunResultsView } from "./RunResults";
import {
  pickerRuns,
  readPaperResult,
  resultsIndex,
  resultsPapers,
  runEvidence,
  runResultsData,
  selectRun,
  valueText,
  type RunReader,
} from "./runModel";

// library-api's golden examples at v0.34.0, `go/contract/testdata/run/`.
const run: Run = runJson as Run;
const result = resultJson as Result;
const summaries = resultListJson.items as ResultSummary[];
const paperId = result.paperId;
const sets = [reviewSetJson, runWideJson] as ReviewSet[];

const fakeReader = (list: ResultSummary[] = summaries): RunReader => ({
  listResults: async (req) => list.filter((s) => !req.paperId || s.paperId === req.paperId),
  unsigned: {
    getResult: async (req) => {
      if (req.resultId !== summaries[0].id) throw new Error(`unknown result ${req.resultId}`);
      return result;
    },
  },
});

const ready = async (id = paperId) => runResultsData(run, await readPaperResult(fakeReader(), "t1", run.id, id), sets, id);

describe("readPaperResult and runResultsData", () => {
  it("read the paper's result, and the chosen items of the paper's set and of the run-wide set", async () => {
    const data = await ready();
    expect(data.result?.id).toBe(result.id);
    const selectedKeys = (set: ReviewSet) => set.reviewItems.filter((i) => i.selected).map((i) => i.key);
    expect(data.paperItems.map((i) => i.key)).toEqual(selectedKeys(reviewSetJson as ReviewSet));
    expect(data.runWideItems.map((i) => i.key)).toEqual(selectedKeys(runWideJson as ReviewSet));
  });

  it("hold no result for a paper the run did not read", async () => {
    expect((await ready("other")).result).toBeNull();
  });
});

describe("pickerRuns", () => {
  const named = (id: string, name: string, recorded: string) => ({ ...run, id, name, recorded });

  it("lists the named runs newest first, then the loads a raw archive path names, newest first, hiding none", () => {
    const runs = [
      named("a", "run-1", "2026-10-01T00:00:00Z"),
      named("b", "archive/2026-09/load", "2026-09-01T00:00:00Z"),
      named("c", "run-2", "2026-12-01T00:00:00Z"),
      named("d", "archive/2026-11/load", "2026-11-01T00:00:00Z"),
    ];
    const { named: recent, earlier } = pickerRuns(runs);
    expect(recent.map((r) => r.id)).toEqual(["c", "a"]);
    expect(earlier.map((r) => r.id)).toEqual(["d", "b"]);
  });
});

describe("selectRun", () => {
  const older = { ...run, id: "run-0", recorded: "2026-11-01T00:00:00Z" };

  it("is the latest run without an id, and the run an id names with one", () => {
    expect(selectRun([older, run])?.id).toBe(run.id);
    expect(selectRun([older, run], older.id)?.id).toBe(older.id);
  });

  it("is null for a topic with no run, or an id the topic has no run by", () => {
    expect(selectRun([])).toBeNull();
    expect(selectRun([run], "elsewhere")).toBeNull();
  });
});

describe("resultsPapers", () => {
  it("lists each paper the run holds results for once, in the run's order", async () => {
    const second = { ...summaries[0], id: "result-2", paperId: "p2" };
    const again = { ...summaries[0], id: "result-3" };
    expect(await resultsPapers(fakeReader([summaries[0], second, again]), "t1", run.id)).toEqual([paperId, "p2"]);
  });
});

describe("resultsIndex", () => {
  it("titles each paper by its publication, and keeps the id of a paper the topic no longer lists", () => {
    expect(resultsIndex(["p1", "p2"], [{ id: "p1", publication: { title: "A trial" } }])).toEqual([
      { paperId: "p1", title: "A trial" },
      { paperId: "p2", title: "p2" },
    ]);
  });
});

describe("runEvidence", () => {
  it("draws each place as approximate: a quote as quoted from the paper, a table by where the paper puts it, none as not found", async () => {
    const ev = runEvidence(await ready(), { id: paperId, title: "A trial" });
    const excerpt = (key: string) =>
      renderToStaticMarkup(<Excerpt place={ev.places.find((p) => p.id === key)!} source={ev.sources[0]} />);
    const [quote, table] = ["counts", "label"].map(excerpt);
    expect(quote).toContain(`<q class="mc-excerpt-quote">${result.evidence[0].text}</q>`);
    expect(table).toContain(result.evidence[1].text);
    for (const markup of [quote, table]) {
      expect(markup).toContain("Approximate");
      expect(markup).not.toContain("Not found");
      expect(markup).not.toContain("Nothing in this paper matches");
    }
  });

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
