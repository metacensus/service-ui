import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import AnalysisReadiness from "./AnalysisReadiness";

vi.mock("@/lib/routerLink", async () => (await import("../queryFixtures")).routerLinkStub());

describe("AnalysisReadiness", () => {
  it("counts the decisions still open and links to adjudication", () => {
    const html = renderToStaticMarkup(<AnalysisReadiness topicId="t1" ambiguous={{ made: 3, total: 5 }} />);
    expect(html).toContain("2 low-confidence extraction decisions are still open");
    expect(html).toContain('href="/topics/t1/topic-review"');
  });

  it("speaks generally while the count is unknown", () => {
    expect(renderToStaticMarkup(<AnalysisReadiness topicId="t1" ambiguous={null} />)).toContain(
      "Not enough of the extracted data"
    );
  });
});
