import type { ExtractionSummary } from "../model";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Extraction as ExtractionRead } from "../data/reads";
import Extraction, { ExtractionHeatmap } from "./Extraction";

vi.mock("@/lib/routerLink", async () => (await import("../queryFixtures")).routerLinkStub());

const summary: ExtractionSummary = {
  extracted: 2,
  failed: 1,
  rows: 40,
  overall: { judged: 2, total: 5 },
  kinds: ["alpha", "beta"],
  papers: [
    { paperId: "paper-a", overall: { judged: 2, total: 2 }, byKind: { alpha: { judged: 2, total: 2 } } },
    { paperId: "paper-b", overall: { judged: 0, total: 3 }, byKind: { alpha: { judged: 0, total: 3 } } },
  ],
  papersJudged: 1,
  unjudgedMandatory: 0,
};

const render = (state: Partial<ExtractionRead>) =>
  renderToStaticMarkup(
    <Extraction
      topicId="t1"
      extraction={{ runId: "r1", summary: null, isPending: false, isError: false, refetch: async () => {}, ...state }}
    />
  );

describe("Extraction", () => {
  it("says when no run is linked", () => {
    const html = render({ runId: null });
    expect(html).toContain("No extraction yet");
    expect(html).not.toContain("Review");
  });

  it("is loading while the run is pending", () => {
    expect(render({ isPending: true })).toContain("Loading the extraction");
  });

  it("offers a retry when the run fails", () => {
    const html = render({ isError: true });
    expect(html).toContain("Could not load the extraction");
    expect(html).toContain("Try again");
  });

  it("gives papers extracted and failed, and the data rows", () => {
    const html = render({ summary });
    expect(html).toMatch(/Papers extracted<\/dt><dd[^>]*>2/);
    expect(html).toMatch(/Papers failed<\/dt><dd[^>]*>1/);
    expect(html).toMatch(/Data rows<\/dt><dd[^>]*>40/);
    expect(html).not.toContain("Identity columns");
  });

  it("gives the run's figures and links to review and explore", () => {
    const html = render({ summary });
    expect(html).toContain("1 of 2 papers");
    expect(html).toContain("2 of 5 items judged");
    expect(html).toContain('href="/topics/t1/topic-review"');
    expect(html).toContain('href="/topics/t1/topic-review/data"');
  });
});

describe("ExtractionHeatmap", () => {
  it("draws one cell per paper per item kind", () => {
    const html = renderToStaticMarkup(<ExtractionHeatmap summary={summary} />);
    expect(html).toContain("1 of 2 papers fully judged");
    expect(html.match(/class="h-4 /g)).toHaveLength(4);
    expect(html).toContain('title="paper-a · alpha: 2 of 2 items judged" class="h-4 bg-emerald-600"');
    expect(html).toContain('title="paper-b · alpha: 0 of 3 items judged" class="h-4 bg-gray-200"');
    expect(html).toContain('title="paper-a · beta: nothing to review" class="h-4 bg-white"');
  });
});
