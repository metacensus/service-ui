import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, params, children }: { to: string; params: Record<string, string>; children: ReactNode }) => (
    <a href={to.replace(/\$(\w+)/g, (_, key: string) => params[key]!)}>{children}</a>
  ),
}));

import { CATEGORY_HUES, categoryHues } from "../model/colour";
import { QUESTION_STATES, stateLabel, stateOf, walkStart, type EvidenceQuestion } from "../model/evidenceQuestion";
import AllQuestions from "./AllQuestions";
import { StateChip } from "./shared";
import MyQueue from "./MyQueue";
import QuestionsByCategory from "./QuestionsByCategory";
import QuestionsByPerson from "./QuestionsByPerson";
import QuestionsByStatus from "./QuestionsByStatus";

const people = [
  { id: "u1", name: "Ada" },
  { id: "u2", name: "Bo" },
];
const questions: EvidenceQuestion[] = [
  { id: "q1", text: "Is dose tracked?", category: "Methods", paperIds: ["a", "b"], holders: [] },
  { id: "q2", text: "Is blinding stated?", category: "Methods", paperIds: ["a"], holders: [{ userId: "u1", answered: false }] },
  {
    id: "q3",
    text: "Is the effect large?",
    category: "Outcomes",
    paperIds: ["a", "b", "c"],
    holders: [
      { userId: "u1", answered: true },
      { userId: "u2", answered: true },
    ],
  },
];

describe("state and colour", () => {
  it("derives a question's state from its holders", () => {
    expect(questions.map(stateOf)).toEqual(["unclaimed", "held", "answered"]);
  });

  it("draws every state as a neutral chip with no hue", () => {
    for (const state of QUESTION_STATES) {
      const markup = renderToStaticMarkup(<StateChip state={state} />);
      expect(markup).toContain("mc-status-chip-neutral");
      expect(markup).toContain(stateLabel[state]);
      expect(markup).not.toMatch(/mc-status-chip-(positive|progress|caution|problem)|--mc-series/);
    }
  });

  it("gives each category a series hue, repeating past the scale", () => {
    const hues = categoryHues([...questions, { ...questions[0]!, category: "Risk" }, { ...questions[0]!, category: "Fourth" }]);
    expect(hues.get("Methods")).toBe(CATEGORY_HUES[0]);
    expect(hues.get("Outcomes")).toBe(CATEGORY_HUES[1]);
    expect(hues.get("Fourth")).toBe(CATEGORY_HUES[0]);
  });
});

describe("QuestionsByCategory", () => {
  it("groups by category with a claim per section and a tick per row", () => {
    const markup = renderToStaticMarkup(<QuestionsByCategory topicId="t1" questions={questions} people={people} userId="u1" />);
    expect(markup).toContain("Methods questions");
    expect(markup).toContain("Outcomes questions");
    expect(markup).toContain("Is blinding stated?");
  });
});

describe("QuestionsByStatus", () => {
  it("lists a question in the band of its state", () => {
    const markup = renderToStaticMarkup(<QuestionsByStatus topicId="t1" questions={questions} people={people} userId="u1" />);
    for (const band of ["Unclaimed", "Held", "Answered"]) expect(markup).toContain(`aria-label="${band}"`);
    expect(markup).toContain("Is dose tracked?");
    expect(markup).toContain("Ada, Bo");
  });
});

describe("QuestionsByPerson", () => {
  it("gives each member a column, open and answered apart, and keeps every holder's tile", () => {
    const markup = renderToStaticMarkup(<QuestionsByPerson topicId="t1" questions={questions} people={people} userId="u1" />);
    expect(markup).toContain('aria-label="Ada, open"');
    expect(markup).toContain('aria-label="Ada, answered"');
    expect(markup).toContain('aria-label="Bo, answered"');
    expect(markup.match(/Is the effect large\?/g)).toHaveLength(2);
    expect(markup).toContain("3 references");
    expect(markup).toContain("Outcomes");
  });
});

describe("AllQuestions", () => {
  it("opens on by category and offers the three views", () => {
    const markup = renderToStaticMarkup(<AllQuestions topicId="t1" questions={questions} people={people} userId="u1" />);
    for (const label of ["By category", "By status", "By person"]) expect(markup).toContain(label);
    expect(markup).toContain("Methods questions");
  });

  it("says there are none when the list is empty", () => {
    const markup = renderToStaticMarkup(<AllQuestions topicId="t1" questions={[]} people={people} userId="u1" />);
    expect(markup).toContain("No evidence questions are stored for this topic yet.");
  });
});

describe("MyQueue", () => {
  it("lists the member's questions, open first", () => {
    const markup = renderToStaticMarkup(<MyQueue topicId="t1" questions={questions} userId="u1" />);
    expect(markup).not.toContain("Is dose tracked?");
    expect(markup.indexOf("Is blinding stated?")).toBeLessThan(markup.indexOf("Is the effect large?"));
  });

  it("says the queue is empty when the member holds none", () => {
    const markup = renderToStaticMarkup(<MyQueue topicId="t1" questions={questions} userId="nobody" />);
    expect(markup).toContain("No evidence questions are in your queue.");
  });
});

describe("a question's walk", () => {
  const walk = "/topics/t1/topic-analysis/questions";

  it("opens a question part-way through at its first paper, an answered one at its overall answer", () => {
    expect(walkStart(questions[1]!, "u1")).toEqual({ to: "paper", paperId: "a" });
    expect(walkStart(questions[2]!, "u1")).toEqual({ to: "answer" });
  });

  it("opens an unheld question, and one answered only by others, at its first paper", () => {
    expect(walkStart(questions[0]!, "u1")).toEqual({ to: "paper", paperId: "a" });
    expect(walkStart(questions[1]!, "u2")).toEqual({ to: "paper", paperId: "a" });
  });

  it("opens a question with no paper at its overall answer", () => {
    expect(walkStart({ ...questions[0]!, paperIds: [] }, "u1")).toEqual({ to: "answer" });
  });

  it("links each question in the queue and in every view to where its walk opens", () => {
    const part = `href="${walk}/q2/papers/a"`;
    const done = `href="${walk}/q3/answer"`;
    const queue = renderToStaticMarkup(<MyQueue topicId="t1" questions={questions} userId="u1" />);
    expect(queue).toContain(part);
    expect(queue).toContain(done);
    for (const initialView of ["category", "status", "person"] as const) {
      const markup = renderToStaticMarkup(
        <AllQuestions topicId="t1" questions={questions} people={people} userId="u1" initialView={initialView} />,
      );
      expect(markup).toContain(part);
      expect(markup).toContain(done);
      if (initialView !== "person") expect(markup).toContain(`href="${walk}/q1/papers/a"`);
    }
  });
});
