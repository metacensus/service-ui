import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import AnalysisReadiness from "./AnalysisReadiness";

vi.mock("@/lib/routerLink", async () => (await import("../queryFixtures")).routerLinkStub());

describe("AnalysisReadiness", () => {
  it("counts the mandatory items still unjudged and links to adjudication", () => {
    const html = renderToStaticMarkup(<AnalysisReadiness topicId="t1" hasRun unjudgedMandatory={2} />);
    expect(html).toContain("2 mandatory items are still unjudged");
    expect(html).toContain('href="/topics/t1/topic-review"');
  });

  it("says every mandatory item is judged at zero", () => {
    expect(renderToStaticMarkup(<AnalysisReadiness topicId="t1" hasRun unjudgedMandatory={0} />)).toContain(
      "Every mandatory item is judged"
    );
  });

  it("speaks generally while the count is unknown", () => {
    expect(renderToStaticMarkup(<AnalysisReadiness topicId="t1" hasRun unjudgedMandatory={null} />)).toContain(
      "Not enough of the extracted data"
    );
  });

  it("says analysis follows extraction, with nothing to adjudicate, when there is no run", () => {
    const html = renderToStaticMarkup(<AnalysisReadiness topicId="t1" hasRun={false} unjudgedMandatory={null} />);
    expect(html).toContain("Analysis opens once the papers are extracted");
    expect(html).not.toContain("Adjudicate");
  });
});
