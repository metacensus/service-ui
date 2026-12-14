import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { SpecContent } from "../spec/model";
import { draftFor } from "../spec/model";
import type { SpecHandle } from "../spec/useSpec";
import { changedStep, stepsFixture } from "./fixtures";
import ModelSteps, { CAPTION, NO_PLAN } from "./ModelSteps";
import { askToChange, callOf, codeOf, quoteOf } from "./steps";

const plan = stepsFixture().specs[0]!.plan;
const render = (content: SpecContent, proposed?: Parameters<typeof ModelSteps>[0]["proposed"]) =>
  renderToStaticMarkup(
    <ModelSteps topicId="t1" view={{ content }} spec={{} as SpecHandle} chat={{ fill: vi.fn(), explain: vi.fn() }} proposed={proposed} />,
  );

describe("the steps as written", () => {
  it("reads a step as its call and parameters", () => {
    expect(callOf(plan[0]!)).toBe("pool(model=random_effects)");
    expect(callOf(plan[1]!)).toBe("leave_one_out()");
  });

  it("names the step in what it asks to change and in what it quotes", () => {
    expect(askToChange(plan[0]!, 1)).toBe("I'd like to change step 1, pool(model=random_effects), so that ");
    expect(quoteOf(plan[1]!, 2)).toEqual({ element: "Agent's model, step 2", text: "leave_one_out()" });
  });

  it("puts a parameter on each line of the code", () => {
    expect(codeOf(plan[0]!)).toBe("pool(\n  model=random_effects\n)");
    expect(codeOf(plan[1]!)).toBe("leave_one_out()");
  });
});

describe("Agent's model", () => {
  const content = { ...draftFor("run-1", "s001"), plan };

  it("is labelled and captioned, with one numbered line per step in order", () => {
    const html = render(content);
    expect(html).toContain("Agent&#x27;s model");
    expect(html).toContain(CAPTION);
    expect(html.indexOf("pool(model=random_effects)")).toBeLessThan(html.indexOf("leave_one_out()"));
    expect(html.match(/<li/g)).toHaveLength(2);
  });

  it("marks the step a proposal changes", () => {
    const html = render(content, changedStep);
    expect(html).toMatch(/<li data-proposed="Changed">/);
    expect(html.match(/data-proposed/g)).toHaveLength(1);
  });

  it("says the agent sets the steps when there is no plan", () => {
    const html = render(draftFor("run-1", "s001"));
    expect(html).toContain(NO_PLAN);
    expect(html).not.toContain("<ol");
  });
});
