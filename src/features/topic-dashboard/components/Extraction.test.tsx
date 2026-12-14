import type { ExtractionSummary } from "@/features/reviewer-workspace/model/extractionSummary";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Extraction as ExtractionRead } from "../data/reads";
import Extraction, { ExtractionHeatmap } from "./Extraction";

vi.mock("@/lib/routerLink", async () => (await import("../queryFixtures")).routerLinkStub());

const empty = { made: 0, total: 0 };
const summary = {
  kinds: ["inferred", "derived", "verbatim"],
  paperCount: 2,
  rowCount: 40,
  identityColumnCount: 3,
  papersAdjudicated: 1,
  tasks: { made: 2, total: 5 },
  heatmap: ["A_2001", "B_2002"].map((paperId, i) => ({
    paperId,
    label: paperId,
    overall: empty,
    byKind: {
      inferred: empty,
      derived: i === 0 ? { made: 2, total: 2 } : { made: 0, total: 3 },
      verbatim: empty,
    },
  })),
} as unknown as ExtractionSummary;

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

  it("shows the identity columns when known and a dash when not", () => {
    expect(render({ summary })).toContain("Identity columns");
    expect(render({ summary: { ...summary, identityColumnCount: null } })).toMatch(/Identity columns<\/dt><dd[^>]*>—/);
  });

  it("gives the run's figures and links to review and explore", () => {
    const html = render({ summary });
    expect(html).toContain("Data rows");
    expect(html).toContain("1 of 2 papers");
    expect(html).toContain('href="/topics/t1/topic-review"');
    expect(html).toContain('href="/topics/t1/topic-review/data"');
  });
});

describe("ExtractionHeatmap", () => {
  it("draws one cell per paper per task kind", () => {
    const html = renderToStaticMarkup(<ExtractionHeatmap summary={summary} />);
    expect(html).toContain("1 of 2 papers fully adjudicated");
    expect(html.match(/class="h-4 /g)).toHaveLength(6);
    expect(html).toContain('title="A_2001 · Derived: 2 of 2 review tasks decided" class="h-4 bg-emerald-600"');
    expect(html).toContain('title="B_2002 · Derived: 0 of 3 review tasks decided" class="h-4 bg-gray-200"');
  });
});
