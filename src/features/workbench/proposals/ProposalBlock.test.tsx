import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AnalysisSpec_Change_Kind as Kind, AnalysisSpec_Part as Part } from "@metacensus/library-api";
import { ProposalBlock, type ProposalBlockProps } from "./ProposalBlock";

const none = () => {};
const props = (over: Partial<ProposalBlockProps> = {}): ProposalBlockProps => ({
  effect: "Keeps all three studies poolable; leaves none out.",
  lines: [
    { part: Part.Measure, key: "", kind: Kind.Changed },
    { part: Part.Filter, key: "region", kind: Kind.Added },
  ],
  status: "live",
  busy: false,
  saving: false,
  runs: () => false,
  onPreview: none,
  onApply: none,
  onUndo: none,
  onDismiss: none,
  onRestore: none,
  ...over,
});
const render = (over?: Partial<ProposalBlockProps>) => renderToStaticMarkup(<ProposalBlock {...props(over)} />);

describe("a live proposal", () => {
  const html = render();

  it("titles its changes, ticks one line each, and states its effect", () => {
    expect(html).toContain('aria-label="Proposal · 2 changes"');
    expect(html.match(/type="checkbox" class="mc-choice-input" checked=""/g)).toHaveLength(2);
    expect(html).toContain("Change the measure");
    expect(html).toContain("Add filter region");
    expect(html).toContain("Keeps all three studies poolable; leaves none out.");
  });

  it("offers Apply, a Preview toggle and Dismiss, and is reached by tab", () => {
    expect(html).toContain('tabindex="0"');
    expect(html).toMatch(/>Apply</);
    expect(html).toMatch(/aria-pressed="false"[^>]*>Preview</);
    expect(html).toMatch(/>Dismiss</);
  });

  it("names Apply and run when applying its ticked changes also runs them", () => {
    expect(render({ runs: () => true })).toMatch(/>Apply and run</);
  });

  it("applies nothing while the spec is saving", () => {
    expect(render({ saving: true })).toMatch(/disabled="">Apply</);
  });
});

describe("a proposal no longer live", () => {
  it("folds once applied to the count it wrote and Undo", () => {
    const html = render({ status: "applied", applied: 1 });
    expect(html).toMatch(/Applied 1 change ·.*>Undo</);
    expect(html).not.toContain("checkbox");
  });

  it("says what an applied change leaves to do, and offers no Undo once a newer revision stands", () => {
    const html = render({ status: "applied", applied: 1, note: "Confirm the studies below, then run it.", onUndo: undefined });
    expect(html).toContain("Confirm the studies below, then run it.");
    expect(html).not.toContain("Undo");
  });

  it("folds once dismissed to Restore", () => {
    expect(render({ status: "dismissed" })).toMatch(/Proposal dismissed ·.*>Restore</);
  });

  it("says it is superseded, and offers nothing to press", () => {
    const html = render({ status: "superseded" });
    expect(html).toContain("Superseded by a newer proposal.");
    expect(html).not.toContain("<button");
  });
});
