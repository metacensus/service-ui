import { AnalysisNotPoolable_Reason, AnalysisSpec_Change_Kind, AnalysisSpec_Part } from "@metacensus/library-api";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SPEC, TITLES, studiesFixture, uncountedFixture } from "./fixtures";
import { studyRows } from "./model";
import { StudiesView, type StudiesViewProps } from "./Studies";

const fixture = studiesFixture();
const spec = fixture.specs.find((s) => s.id === SPEC)!;
const results = new Map(fixture.results.map((r) => [r.paperId, r]));
const known = { comparability: spec.comparability, inclusion: spec.preview?.inclusion };

const props = (over: Partial<StudiesViewProps> = {}): StudiesViewProps => ({
  inclusion: spec.preview!.inclusion!,
  notPoolable: [],
  confirmation: undefined,
  rows: studyRows(spec.comparability, known, results),
  choices: 4,
  name: (id) => TITLES[id] ?? id,
  run: fixture.runs[0],
  results,
  folded: false,
  onReopen: vi.fn(),
  onLeaveOut: vi.fn(),
  onLeaveOutAll: vi.fn(),
  onPutBack: vi.fn(),
  onConfirm: vi.fn(),
  busy: false,
  ...over,
});

const markup = (over?: Partial<StudiesViewProps>) => renderToStaticMarkup(<StudiesView {...props(over)} />);

describe("the studies list", () => {
  it("counts what the revision keeps, whether it can be pooled and whether it is confirmed", () => {
    const html = markup();
    expect(html).toContain("3 studies");
    expect(html).toContain("6 candidate rows in 5 papers");
    expect(html).toContain("Can be pooled");
    expect(html).toContain("Not confirmed");
  });

  it("says why the studies cannot be pooled", () => {
    expect(markup({ notPoolable: [AnalysisNotPoolable_Reason.FewerThanTwoStudies] })).toContain("Cannot be pooled: fewer than two studies");
  });

  it("draws a row per study with its estimate, n, value and state, and a left-out study's reason", () => {
    const html = markup();
    for (const title of Object.values(TITLES)) expect(html).toContain(title);
    expect(html).toContain("1.8 (95% CI 1.1–2.9)");
    expect(html).toContain("Reported");
    expect(html).toContain("Reports the same patients as the second study.");
    expect(html).toContain("It holds no effect with its interval or counts");
  });

  it("flags an agent's choice with a dot and its one line of why", () => {
    const html = markup();
    expect(html.match(/aria-label="Agent&#x27;s choice"/g)).toHaveLength(2);
    expect(html).toContain("The larger of the paper&#x27;s two rows.");
  });

  it("offers Leave out on a used study and Put back on one left out, and none on a paper not used", () => {
    const html = markup();
    expect(html).toContain('aria-label="Leave out Nadir toxicity after fluorouracil"');
    expect(html).toContain('aria-label="Put back A second report of one cohort"');
    expect(html).not.toContain("Leave out A trial without an effect");
    expect(html).not.toContain("Put back A trial without an effect");
  });

  it("expands a row to its candidate rows, the values as printed, how obtained and the quote", () => {
    const html = markup({ defaultExpanded: ["p1"] });
    expect(html).toContain("Data drawn from Nadir toxicity after fluorouracil");
    expect(html).toContain("Used");
    expect(html).toContain("Not used: Another row stands for its study");
    expect(html).toContain("row p1-1");
    expect(html).toContain("Printed in the paper");
    expect(html).toContain("The odds ratio was 1.8 (95% CI 1.1 to 2.9) among 120 patients.");
    expect(html).toContain("effect size ci lower");
  });

  it("draws a source through the slot where one is given, and plain where it is not", () => {
    const source = vi.fn(({ children }) => <span data-source>{children}</span>);
    const html = markup({ defaultExpanded: ["p1"], source });
    expect(source).toHaveBeenCalledWith(expect.objectContaining({ reference: "p1-0/effect_size" }));
    expect(html).toContain("data-source");
    expect(markup({ defaultExpanded: ["p1"] })).not.toContain("data-source");
  });

  it("draws each study's estimate and n through the slot, as the cells of its standing row", () => {
    const source = vi.fn(({ children }) => <span data-source>{children}</span>);
    const html = markup({ source });
    const references = source.mock.calls.map(([slot]) => slot.reference);
    expect(references).toEqual(expect.arrayContaining(["p1-0/effect_size", "p1-0/n_total"]));
    expect(html).toContain('<span data-source="true">1.8 (95% CI 1.1–2.9)</span>');
    expect(html).toContain('<span data-source="true">120</span>');
    // A study with no estimate draws its dash plain.
    expect(references).not.toContain("p4-0/effect_size");
  });

  it("shows a previewed proposal's state on its study", () => {
    const rows = studyRows(spec.comparability, known, results, [
      { part: AnalysisSpec_Part.Exclusion, key: "p3", kind: AnalysisSpec_Change_Kind.Removed },
    ]);
    const html = markup({ rows });
    expect(html).toContain("Proposed: put back");
    expect(html).toContain("was left out");
    expect(html.match(/data-proposed/g)).toHaveLength(1);
  });

  it("dots a study the live proposal touches at rest, and not while it shows the proposed state", () => {
    const pending = [{ part: AnalysisSpec_Part.Exclusion, key: "p3", kind: AnalysisSpec_Change_Kind.Removed }];
    expect(markup({ marks: { pending } }).match(/A proposal is pending/g)).toHaveLength(1);
    expect(markup()).not.toContain("A proposal is pending");
    expect(markup({ rows: studyRows(spec.comparability, known, results, pending), marks: { pending } })).not.toContain("A proposal is pending");
  });

  it("dots the folded list once while the live proposal touches any of its studies", () => {
    const pending = [{ part: AnalysisSpec_Part.Exclusion, key: "p3", kind: AnalysisSpec_Change_Kind.Removed }];
    const confirmation = { recorded: "", topicId: "t1", analysisSpecId: SPEC, revision: 4, userId: "u1" };
    expect(markup({ confirmation, folded: true, marks: { pending } }).match(/A proposal is pending/g)).toHaveLength(1);
    expect(markup({ confirmation, folded: true })).not.toContain("A proposal is pending");
  });

  it("flashes the study an Apply wrote", () => {
    const html = markup({ marks: { applied: [{ part: AnalysisSpec_Part.Study, key: "p1", kind: AnalysisSpec_Change_Kind.Changed }] } });
    expect(html.match(/data-applied/g)).toHaveLength(1);
    expect(html).toMatch(/data-applied="">.*Nadir toxicity/);
  });

  it("closes with the confirmation and its agreement, counting the agent's choices", () => {
    const html = markup();
    expect(html).toContain("Confirm 3 studies as inputs");
    expect(html).toContain("You agree these rows stand for each study. 4 agent choices inside.");
  });

  it("once confirmed, reads confirmed with its revision and folds to one line of the used studies' names", () => {
    const html = markup({
      confirmation: { recorded: "", topicId: "t1", analysisSpecId: SPEC, revision: 4, userId: "u1" },
      folded: true,
    });
    expect(html).toContain("confirmed · rev 4");
    expect(html).toContain("var(--wb-confirmed)");
    expect(html).toContain("Nadir toxicity after fluorouracil, Dose-limiting events in a cohort, Registry follow-up");
    expect(html).toContain("Show studies");
    expect(html).not.toContain("Confirm 3 studies");
    expect(html).not.toContain("<table");
  });

  it("puts what follows the confirmation beneath the list", () => {
    expect(markup({ footer: <button type="button">Run</button> })).toContain(">Run</button>");
  });
});

describe("the studies list of a revision the server has not counted", () => {
  const bare = uncountedFixture();
  const unknown = { comparability: spec.comparability, inclusion: undefined };
  const uncounted = (over: Partial<StudiesViewProps> = {}) =>
    markup({
      inclusion: undefined,
      rowsKept: 4,
      rows: studyRows(spec.comparability, unknown, new Map(bare.results.map((r) => [r.paperId, r]))),
      ...over,
    });

  it("counts the rows the filters keep and leaves the studies to the run", () => {
    const html = uncounted();
    expect(html).toContain("4 rows match these filters. The run decides which studies it pools.");
    expect(html).not.toContain("studies found");
    expect(html).not.toContain("Can be pooled");
  });

  it("agrees with its count", () => {
    expect(uncounted({ rowsKept: 1 })).toContain("1 row matches these filters.");
    expect(uncounted({ rowsKept: 0 })).toContain("No row matches these filters. Change them under Your data to keep some.");
  });

  it("says it is counting, or why it cannot", () => {
    expect(uncounted({ rowsKept: undefined })).toContain("Counting the rows these filters keep.");
    expect(uncounted({ rowsKept: undefined, unread: "No run." })).toContain("No run.");
  });

  it("lists the studies the spec names, each with Leave out or Put back, and none the server would drop", () => {
    const html = uncounted();
    expect(html).toContain('aria-label="Leave out Nadir toxicity after fluorouracil"');
    expect(html).toContain('aria-label="Put back A second report of one cohort"');
    expect(html).not.toContain("A trial without an effect");
  });

  it("builds a row for each study the spec names, whatever the filters keep of its rows", () => {
    const rows = studyRows(spec.comparability, unknown, new Map());
    expect(rows.map((row) => [row.paperId, row.state])).toEqual([
      ["p1", "used"],
      ["p2", "used"],
      ["p3", "left out"],
      ["p5", "used"],
    ]);
    const outcomeOf = (paperId: string) =>
      bare.results.find((r) => r.paperId === paperId)?.rows.map((row) => row.cells.find((c) => c.field === "outcome")?.values[0]?.term?.id);
    expect(outcomeOf("p5")).toEqual(["response"]);
  });

  it("marks a study the spec names as in the spec, not used, and a left-out one as left out", () => {
    const html = uncounted();
    expect(html.match(/In the spec/g)).toHaveLength(3);
    expect(html.match(/Left out<\/span>/g)).toHaveLength(1);
    expect(html).not.toContain(">Used<");
    expect(markup()).toContain(">Used<");
  });

  it("names an open study's row as in the spec, not used", () => {
    const html = uncounted({ defaultExpanded: ["p5"] });
    expect(html).toContain("In the spec<span");
    expect(html).not.toContain("Used<span");
  });

  it("says the run picks the studies where the spec names none", () => {
    expect(uncounted({ rows: [] })).toContain("The spec names no study yet; the run picks them from these rows.");
    expect(markup({ rows: [] })).toContain("No study is in the selection.");
  });

  it("confirms the rows without a number, and not when none are kept", () => {
    const html = uncounted();
    expect(html).toContain("Confirm these rows as inputs");
    expect(html).toContain("the run decides which studies it pools. 4 agent choices inside.");
    expect(html).not.toMatch(/Confirm \d/);
    expect(uncounted({ rowsKept: 0 })).toMatch(/<button[^>]*disabled[^>]*>Confirm these rows as inputs/);
  });
});

describe("the studies that no longer fit the question", () => {
  const fits = new Map([
    ["p1", { fails: ["Outcome (outcome) is response, and the question keeps toxicity."], unsaid: [] }],
    ["p2", { fails: ["Filter region is US, and the question keeps EU."], unsaid: [{ text: "Outcome (outcome): No value in this field.", field: "outcome" }] }],
    ["p5", { fails: [], unsaid: [{ text: "Outcome (outcome): No value in this field. Recorded under outcome_text.", field: "outcome", under: "outcome_text" }] }],
  ]);
  const fitted = () => studyRows(spec.comparability, known, results, undefined, undefined, fits);

  it("marks each with the clause it fails, counts them above the list, and removes none", () => {
    const html = markup({ rows: fitted() });
    expect(html).toContain("2 studies no longer fit the question");
    expect(html).toContain("Nothing is removed");
    expect(html).toContain("Outcome (outcome) is response, and the question keeps toxicity.");
    expect(html).toContain("Filter region is US, and the question keeps EU.");
    expect(html.match(/No longer fits/g)).toHaveLength(2);
    expect(fitted().filter((row) => row.state === "used")).toHaveLength(3);
  });

  it("marks a study with no value in a field apart from one that fails, and counts it apart", () => {
    const html = markup({ rows: fitted() });
    expect(html).toContain("1 study has no value in a field of the question");
    expect(html).toContain("Outcome (outcome): No value in this field. Recorded under outcome_text.");
    expect(html.match(/No value in this field<\/span>/g)).toHaveLength(1);
    expect(html).not.toContain("doesn&#x27;t say");
    expect(markup({ rows: studyRows(spec.comparability, known, results, undefined, undefined, new Map([["p5", fits.get("p5")!]])) })).not.toContain("no longer fit the question");
  });

  it("says in one line how many studies have no value in a field, and under which other field the rest record it", () => {
    const html = markup({ rows: fitted() });
    expect(html).toContain("2 of 3 studies have no value in outcome: 1 recorded under outcome_text.");
    const one = markup({ rows: studyRows(spec.comparability, known, results, undefined, undefined, new Map([["p5", fits.get("p5")!]])) });
    expect(one).not.toContain("of 3 studies have no value");
  });

  it("offers to leave them out in one step, and says nothing when every study fits", () => {
    const onLeaveOutAll = vi.fn();
    expect(markup({ rows: fitted(), onLeaveOutAll })).toContain("Leave out these 2");
    expect(markup()).not.toContain("no longer fit the question");
    expect(markup()).not.toContain("no value in");
  });
});
