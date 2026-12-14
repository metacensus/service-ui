import { describe, expect, it } from "vitest";
import { criteria, ordered } from "./fixtures";
import { choicesOf, choose, criteriaInOrder, firstOpen, next, type Choices } from "./review";

const papers = ["papr:1", "papr:2"];

const done = (choices: Choices, paperId: string) =>
  ordered.reduce((c, { criterionId, options }) => choose(c, paperId, criterionId, options[0].value), choices);

describe("criteriaInOrder", () => {
  it("puts the priors first and the question's own last", () => {
    expect(criteriaInOrder(criteria).map((c) => c.criterionId)).toEqual(["crit:bias", "crit:size", "crit:own"]);
  });
});

describe("next", () => {
  it("leads nowhere until a required criterion is answered", () => {
    expect(next(ordered, {}, papers, "papr:1", 2)).toBeUndefined();
  });

  it("leads on from an optional criterion left blank", () => {
    expect(next(ordered, {}, papers, "papr:1", 0)).toEqual({ to: "criterion", index: 1 });
  });

  it("leads to the paper's next criterion once answered", () => {
    const choices = choose({}, "papr:1", "crit:bias", "low");
    expect(next(ordered, choices, papers, "papr:1", 0)).toEqual({ to: "criterion", index: 1 });
  });

  it("leaves a paper only once every required criterion on it is answered, else leads to the first one open", () => {
    const required = [{ ...ordered[0]!, required: true }, ...ordered.slice(1)];
    const jumped = choose({}, "papr:1", "crit:own", "yes");
    expect(next(required, jumped, papers, "papr:1", 2)).toEqual({ to: "criterion", index: 0 });
    expect(next(ordered, jumped, papers, "papr:1", 2)).toEqual({ to: "paper", paperId: "papr:2" });
  });

  it("leads from the last paper to the overall answer", () => {
    const choices = done(done({}, "papr:1"), "papr:2");
    expect(next(ordered, choices, papers, "papr:2", 2)).toEqual({ to: "overall" });
  });
});

describe("firstOpen", () => {
  it("opens a paper at its first unanswered criterion, else its last", () => {
    expect(firstOpen(ordered, choose({}, "papr:1", "crit:bias", "low"), "papr:1")).toBe(1);
    expect(firstOpen(ordered, done({}, "papr:1"), "papr:1")).toBe(2);
  });
});

describe("choicesOf", () => {
  it("keys the member's answers by paper and criterion, and leaves out another member's", () => {
    const answer = { questionId: "q", paperId: "papr:1", criterionId: "crit:bias", evidence: [] };
    expect(
      choicesOf(
        [
          { ...answer, userId: "u", value: "low" },
          { ...answer, userId: "other", value: "high" },
        ],
        "u",
      ),
    ).toEqual({ "papr:1": { "crit:bias": "low" } });
  });
});
