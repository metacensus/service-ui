import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FixtureBuilder } from "../fake/fixtures";
import { countedTo } from "./Headline";
import { forestScale, ForestPlot } from "./ForestPlot";
import { planLines } from "./PlanFold";
import { ResultView, type ResultViewProps } from "./Result";

const fixture = new FixtureBuilder()
  .spec("s", { revision: 2 })
  .analysis("a1", "s", "Complete", { owner: "u7" })
  .analysis("a2", "s", "Failed", { error: "The fit did not converge." })
  .analysis("a3", "s", "Running")
  .analysis("a4", "s", "NotPoolable")
  .build();
const [complete, failed, running, notPoolable] = fixture.analyses;
const revision = fixture.specs.at(-1)!;

const markup = (over: Partial<ResultViewProps>) =>
  renderToStaticMarkup(
    <ResultView analysis={complete} number={2} revision={revision} member="Ada" name={(id) => `Paper ${id}`} {...over} />,
  );

describe("the result", () => {
  it("names itself, its model, k, revision and member, with its gates, and heads with the pooled estimate", () => {
    const html = markup({});
    expect(html).toContain("Result 2 · random_effects · k = 3 · rev 2 · Ada");
    expect(html).toContain("Gates passed");
    expect(html).toContain('aria-label="Odds ratio 1.80, 95% CI 1.30 to 2.40"');
    expect(html).toContain("text-[64px]");
  });

  it("reads its narrative with each reference resolved, and each of the server's cautions", () => {
    const html = markup({});
    expect(html).toContain("1.80 times those of non-carriers (95% CI 1.30 to 2.40)");
    expect(html).toContain("Fewer than five studies were pooled.");
    expect(html).toContain("Too few studies to measure how much they disagree.");
  });

  it("draws a tab per finding, the forest plot with a row per study and the pooled diamond", () => {
    const html = markup({});
    for (const tab of ["Forest", "Heterogeneity", "Leave one out", "Data"]) expect(html).toContain(`>${tab}<`);
    expect(html).toContain('aria-label="Forest plot"');
    expect(html).toContain("Paper paper-1: 1.80 (95% CI 1.10 to 2.90)");
    expect(html).toContain("Pooled: 1.80 (95% CI 1.30 to 2.40)");
  });

  it("cautions a result whose last plan was set after a result was seen", () => {
    const receipt = complete!.receipt!;
    const seen = { ...complete!, receipt: { ...receipt, fits: [{ ...receipt.fits[0]!, afterResultSeen: true }] } };
    expect(markup({ analysis: seen })).toContain("This plan was set after a result was seen.");
    expect(markup({})).not.toContain("after a result was seen");
  });

  it("says why the studies are not poolable and what would unblock them, with no plot or tabs", () => {
    const html = markup({ analysis: notPoolable, number: 4 });
    expect(html).toContain("Not poolable");
    expect(html).toContain("Fewer than two studies remain.");
    expect(html).toContain("To pool them: Include a second study.");
    expect(html).not.toContain("Forest");
    expect(html).not.toContain('role="tablist"');
  });

  it("says a failed run's error, and that a running one shows once it ends", () => {
    expect(markup({ analysis: failed, number: 1 })).toContain("Result 1 failed: The fit did not converge.");
    expect(markup({ analysis: running, number: 3 })).toContain("Result 3 is running. It shows here once it ends.");
    expect(markup({ analysis: undefined })).toContain("No result yet.");
  });
});

describe("the headline", () => {
  it("counts each figure up to its own places", () => {
    expect([countedTo("1.80", 0), countedTo("1.80", 0.5), countedTo("1.80", 1)]).toEqual(["0.00", "0.90", "1.80"]);
  });
});

describe("the forest plot", () => {
  const rows = [
    { key: "a", label: "A", estimate: 2, lower: 1.2, upper: 3.5, weight: 0.6 },
    { key: "b", label: "B", estimate: 0.8, lower: 0.5, upper: 1.4, weight: 0.4 },
    { key: "c", label: "C", leftOut: true as const },
  ];

  it("shares a scale that holds every interval and the line of no effect", () => {
    expect(forestScale(rows, undefined, "log")).toEqual({ kind: "log", domain: [0.4, 4.375], none: 1 });
    expect(forestScale(rows, undefined, "linear").domain[0]).toBeLessThan(0);
  });

  it("draws the rows in the order a caller shares, a left-out row empty", () => {
    const html = renderToStaticMarkup(
      <ForestPlot label="Forest plot" measure="Odds ratio" rows={rows} scale={forestScale(rows, undefined, "log")} order={["b", "c", "a"]} />,
    );
    expect(html.indexOf("B: 0.8")).toBeLessThan(html.indexOf("A: 2"));
    expect(html).toContain("C (left out)");
    expect(html.match(/class="mc-chart-mark"/g)).toHaveLength(2);
  });
});

describe("the folded plan", () => {
  it("reads each half as one line", () => {
    expect(planLines(revision)).toEqual({
      data: "outcome toxicity · exposure variant · comparator wild type · Odds ratio",
      model: "pool(model=random_effects)",
    });
  });
});
