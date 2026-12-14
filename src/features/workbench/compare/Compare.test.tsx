import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CompareView } from "./Compare";
import { compareFixture, TITLES } from "./fixtures";
import { columnOf, rowsIn, shared, type Side } from "./model";

const fixture = compareFixture();
const name = (paperId: string) => TITLES[paperId] ?? paperId;
const sides: Side[] = fixture.analyses.map((analysis, i) => ({
  analysis,
  number: i + 1,
  revision: fixture.specs.find((s) => s.revision === analysis.specRevision),
  member: "Ada",
}));
const [first, second, notPoolable] = sides as [Side, Side, Side];

const markup = (compared: readonly Side[]) => renderToStaticMarkup(<CompareView sides={compared} name={name} onClose={vi.fn()} />);

describe("the comparison's figures", () => {
  it("share one row order, every study either pooled, and one scale over both", () => {
    const columns = [columnOf(first, name), columnOf(second, name)];
    const { order, scale } = shared(columns);
    expect(order).toEqual(["paper-1", "paper-2", "paper-3"]);
    expect(scale.kind).toBe("log");
    expect(scale.domain[0]).toBeLessThan(1.1);
    expect(scale.domain[1]).toBeGreaterThan(3.7);
    expect(rowsIn(columns[1]!, order, name).at(-1)).toEqual({ key: "paper-3", label: TITLES["paper-3"], leftOut: true });
  });

  it("set each column's cells, a not-poolable one's without an estimate", () => {
    expect(columnOf(first, name).cells).toEqual({ estimate: "1.80", interval: "1.30 to 2.40", iSquared: "12.50%", k: "3", model: "random_effects" });
    expect(columnOf(notPoolable, name).cells).toEqual({ estimate: "Not poolable", interval: "—", iSquared: "—", k: "0", model: "fixed_effects" });
  });
});

describe("the comparison", () => {
  it("names what differs between the revisions, and closes", () => {
    const html = markup([first, second]);
    expect(html).toContain("Result 2 against Result 1: Added the exclusion of A second report of one cohort; changed step s1.");
    expect(html).toContain(">Close comparison<");
  });

  it("draws a column per result with its title line, a 32px headline and a forest plot, a study it left out as an empty row", () => {
    const html = markup([first, second]);
    expect(html).toContain("repeat(2, minmax(0, 1fr))");
    expect(html).toContain("Result 1 · random_effects · k = 3 · rev 1 · Ada");
    expect(html).toContain("Result 2 · fixed_effects · k = 2 · rev 2 · Ada");
    expect(html.match(/text-\[32px\]/g)).toHaveLength(2);
    expect(html).not.toContain("text-[64px]");
    expect(html).toContain(`aria-label="Result 1&#x27;s forest plot"`);
    expect(html).toContain(`aria-label="Result 2&#x27;s forest plot"`);
    expect(html.match(/left out/g)?.length).toBeGreaterThan(0);
  });

  it("tables estimate, interval, I², k and model, the cells that changed from the first in bold", () => {
    const html = markup([first, second]);
    for (const header of ["Estimate", "95% CI", "I²", "k", "Model"]) expect(html).toContain(header);
    expect(html.match(/<strong data-changed="">([^<]*)<\/strong>/g)).toEqual([
      '<strong data-changed="">2</strong>',
      '<strong data-changed="">fixed_effects</strong>',
    ]);
  });

  it("compares a not-poolable result like any other, and three at once", () => {
    const html = markup([first, second, notPoolable]);
    expect(html).toContain("repeat(3, minmax(0, 1fr))");
    expect(html).toContain("Result 3 against Result 1: ");
    expect(html).toMatch(/text-\[32px\][^>]*>Not poolable</);
  });
});
