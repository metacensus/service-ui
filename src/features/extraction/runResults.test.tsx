import { ApiError } from "@metacensus/library-api";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { useQuery } = vi.hoisted(() => ({ useQuery: vi.fn() }));
vi.mock("@tanstack/react-query", () => ({ useQuery }));

import { RunResults, RunResultsView } from "./RunResults";
import { fakeReader, run } from "./runFixtures";
import { readRunResults, runEvidence, valueText } from "./runModel";
import { Value_Kind } from "./runApi/run";

const ready = async (paperId = "p1") => (await readRunResults(fakeReader(), "t1", paperId))!;

describe("readRunResults", () => {
  it("reads the latest run, the paper's result, and the items for the paper or for every paper", async () => {
    const older = { ...run, id: "run-0", recorded: "2026-11-01T00:00:00Z" };
    const data = await readRunResults(fakeReader([older, run]), "t1", "p1");
    expect(data?.run.id).toBe("run-1");
    expect(data?.result?.id).toBe("res-1");
    expect(data?.items.map((i) => i.summary)).toEqual(["Sample size is 120", "Adults only"]);
  });

  it("is undefined for a topic with no run", async () => {
    expect(await readRunResults(fakeReader([]), "t1", "p1")).toBeUndefined();
  });
});

describe("runEvidence", () => {
  it("links each cell to the places its evidence keys name", async () => {
    const ev = runEvidence(await ready(), { id: "p1", title: "A trial" });
    expect(ev.places.map((p) => p.id)).toEqual(["a1", "a2"]);
    expect(ev.places[0]).toMatchObject({ quote: "We enrolled 120 adults." });
    expect(ev.links.filter((l) => l.subject === "cell:s1:Sample size").map((l) => l.place)).toEqual(["a1", "a2"]);
    expect(ev.links.some((l) => l.subject === "cell:s1/arm1:Blinded")).toBe(false);
  });
});

describe("valueText", () => {
  it("says a missing value's reason", () => {
    expect(valueText({ kind: Value_Kind.Missing, text: "", number: "", flag: false, missing: "not_reported" })).toBe(
      "Missing: not reported",
    );
  });
});

describe("RunResultsView", () => {
  it("lists the paper's rows with their values, and the review set as its own list", async () => {
    const markup = renderToStaticMarkup(<RunResultsView data={await ready()} paperId="p1" paperTitle="A trial" />);
    expect(markup).toContain("Randomised trial");
    expect(markup).toContain("120");
    expect(markup).toContain("Missing: not reported");
    expect(markup).toMatch(/<h2[^>]*>Review set<\/h2>/);
    expect(markup).toContain("Adults only");
    expect(markup).toContain("Mandatory");
    expect(markup).not.toContain("Another paper&#x27;s item");
  });

  it("says the paper has no rows when the run has no result for it", async () => {
    const markup = renderToStaticMarkup(<RunResultsView data={await ready("p2")} paperId="p2" paperTitle="B" />);
    expect(markup).toContain("No rows for this paper");
  });
});

describe("RunResults", () => {
  beforeEach(() => vi.clearAllMocks());
  const view = () => renderToStaticMarkup(<RunResults topicId="t1" paperId="p1" paperTitle="A trial" reader={fakeReader()} />);

  it.each([501, 503])("says run results are not available yet when the routes answer %i", (status) => {
    useQuery.mockReturnValue({ data: undefined, error: new ApiError("GET", "/topic/t1/run", status, ""), isPending: false, refetch: vi.fn() });
    const markup = view();
    expect(markup).toContain("Run results are not available yet.");
    expect(markup).not.toContain("could not be loaded");
  });

  it("says the topic has no run", () => {
    useQuery.mockReturnValue({ data: undefined, error: null, isPending: false, refetch: vi.fn() });
    expect(view()).toContain("This topic has no run to show.");
  });
});
