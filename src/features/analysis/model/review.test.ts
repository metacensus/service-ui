import { describe, expect, it } from "vitest";
import { criteria, ordered } from "../components/fixtures";
import { allDone, choicesOf, choose, criteriaInOrder, firstOpen, next, type Choices } from "./review";

const papers = ["papr:1", "papr:2"];

/** Every criterion answered on `paperId`. */
const done = (choices: Choices, paperId: string) =>
  ordered.reduce((c, { criterionId, options }) => choose(c, paperId, criterionId, options[0].value), choices);

describe("criteriaInOrder", () => {
  it("puts the priors first and the question's own last", () => {
    expect(criteriaInOrder(criteria).map((c) => c.criterionId)).toEqual(["crit:bias", "crit:size", "crit:own"]);
  });
});

describe("next", () => {
  it("leads nowhere until the criterion is answered", () => {
    expect(next(ordered, {}, papers, "papr:1", 0)).toBeUndefined();
  });

  it("leads to the paper's next criterion once answered", () => {
    const choices = choose({}, "papr:1", "crit:bias", "low");
    expect(next(ordered, choices, papers, "papr:1", 0)).toEqual({ to: "criterion", index: 1 });
  });

  it("leaves a paper only once every criterion on it is answered", () => {
    const jumped = choose({}, "papr:1", "crit:own", "yes");
    expect(next(ordered, jumped, papers, "papr:1", 2)).toBeUndefined();
    expect(next(ordered, done({}, "papr:1"), papers, "papr:1", 2)).toEqual({ to: "paper", paperId: "papr:2" });
  });

  it("leads from the last paper to the overall answer", () => {
    const choices = done(done({}, "papr:1"), "papr:2");
    expect(next(ordered, choices, papers, "papr:2", 2)).toEqual({ to: "overall" });
    expect(allDone(ordered, choices, papers)).toBe(true);
  });
});

describe("firstOpen", () => {
  it("opens a paper at its first unanswered criterion, else its last", () => {
    expect(firstOpen(ordered, choose({}, "papr:1", "crit:bias", "low"), "papr:1")).toBe(1);
    expect(firstOpen(ordered, done({}, "papr:1"), "papr:1")).toBe(2);
  });
});

describe("choicesOf", () => {
  it("keys the member's answers by paper and criterion", () => {
    expect(
      choicesOf([
        { questionId: "q", paperId: "papr:1", criterionId: "crit:bias", userId: "u", value: "low", evidence: [] },
      ]),
    ).toEqual({ "papr:1": { "crit:bias": "low" } });
  });
});
