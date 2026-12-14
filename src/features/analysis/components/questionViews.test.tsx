import type { Hold, Question } from "@metacensus/library-api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, params, children }: { to: string; params: Record<string, string>; children: ReactNode }) => (
    <a href={to.replace(/\$(\w+)/g, (_, key: string) => params[key]!)}>{children}</a>
  ),
}));

import { CATEGORY_HUES, categoryHues } from "../model/colour";
import { QUESTION_STATES, stateLabel, stateOf } from "../model/evidenceQuestion";
import AllQuestions from "./AllQuestions";
import { StateChip } from "./shared";
import MyQueue from "./MyQueue";
import QuestionsByCategory from "./QuestionsByCategory";
import QuestionsByPerson from "./QuestionsByPerson";
import QuestionsByStatus from "./QuestionsByStatus";

const markupOf = (node: ReactNode) =>
  renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>);

const hold = (userId: string, submitted?: string): Hold => ({
  topicId: "t1",
  questionId: "",
  userId,
  held: true,
  submitted,
});
const question = (q: Pick<Question, "id" | "text" | "category" | "paperIds" | "holders">): Question => ({
  topicId: "t1",
  methodologyId: "m1",
  ...q,
});

const people = [
  { id: "u1", name: "Ada" },
  { id: "u2", name: "Bo" },
];
const questions: Question[] = [
  question({ id: "q1", text: "Is dose tracked?", category: "Methods", paperIds: ["a", "b"], holders: [] }),
  question({ id: "q2", text: "Is blinding stated?", category: "Methods", paperIds: ["a"], holders: [hold("u1")] }),
  question({
    id: "q3",
    text: "Is the effect large?",
    category: "Outcomes",
    paperIds: ["a", "b", "c"],
    holders: [hold("u1", "2026-01-01T00:00:00Z"), hold("u2", "2026-01-02T00:00:00Z")],
  }),
];

describe("state and colour", () => {
  it("derives a question's state from its holders' `submitted`", () => {
    expect(questions.map(stateOf)).toEqual(["unclaimed", "held", "answered"]);
  });

  it("reads a hold that is no longer held as no hold", () => {
    const left = question({ id: "q4", text: "Left?", category: "Methods", paperIds: [], holders: [{ ...hold("u1"), held: false }] });
    expect(stateOf(left)).toBe("unclaimed");
  });

  it("offers no hold controls before the member is known", () => {
    const markup = markupOf(<QuestionsByCategory topicId="t1" questions={questions} people={people} userId={undefined} />);
    expect(markup).not.toContain("Claim:");
    expect(markup).not.toContain("Claim all");
  });

  it("draws every state as a neutral chip with no hue", () => {
    for (const state of QUESTION_STATES) {
      const markup = markupOf(<StateChip state={state} />);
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
    const markup = markupOf(<QuestionsByCategory topicId="t1" questions={questions} people={people} userId="u1" />);
    expect(markup).toContain("Methods questions");
    expect(markup).toContain("Outcomes questions");
    expect(markup).toContain("Is blinding stated?");
  });
});

describe("claiming", () => {
  it("offers Claim, Join and Leave, and nothing to a member who has submitted", () => {
    const category = markupOf(<QuestionsByCategory topicId="t1" questions={questions} people={people} userId="u1" />);
    expect(category).toContain('aria-label="Claim: Is dose tracked?"');
    expect(category).toContain('aria-label="Leave: Is blinding stated?"');
    expect(category).not.toContain("Leave: Is the effect large?");
    expect(category).toContain('aria-label="Claim all Methods questions"');
    expect(category).not.toContain("Claim all Outcomes questions");
    const other = markupOf(<QuestionsByStatus topicId="t1" questions={questions} people={people} userId="u2" />);
    expect(other).toContain('aria-label="Join: Is blinding stated?"');
  });

  it("offers Leave in the queue to a member whose review is open", () => {
    const markup = markupOf(<MyQueue topicId="t1" questions={questions} userId="u1" />);
    expect(markup).toContain('aria-label="Leave: Is blinding stated?"');
  });
});

describe("QuestionsByStatus", () => {
  it("lists a question in the band of its state", () => {
    const markup = markupOf(<QuestionsByStatus topicId="t1" questions={questions} people={people} userId="u1" />);
    for (const band of ["Unclaimed", "Held", "Answered"]) expect(markup).toContain(`aria-label="${band}"`);
    expect(markup).toContain("Is dose tracked?");
    expect(markup).toContain("Ada, Bo");
  });
});

describe("QuestionsByPerson", () => {
  it("gives each member a column, open and answered apart, and keeps every holder's tile", () => {
    const markup = markupOf(<QuestionsByPerson topicId="t1" questions={questions} people={people} />);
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
    const markup = markupOf(<AllQuestions topicId="t1" questions={questions} people={people} userId="u1" />);
    for (const label of ["By category", "By status", "By person"]) expect(markup).toContain(label);
    expect(markup).toContain("Methods questions");
  });

  it("says there are none when the list is empty", () => {
    const markup = markupOf(<AllQuestions topicId="t1" questions={[]} people={people} userId="u1" />);
    expect(markup).toContain("you claim one to answer it paper by paper.");
  });
});

describe("MyQueue", () => {
  it("lists the member's questions, open first", () => {
    const markup = markupOf(<MyQueue topicId="t1" questions={questions} userId="u1" />);
    expect(markup).not.toContain("Is dose tracked?");
    expect(markup.indexOf("Is blinding stated?")).toBeLessThan(markup.indexOf("Is the effect large?"));
  });

  it("says the queue is empty when the member holds none", () => {
    const markup = markupOf(<MyQueue topicId="t1" questions={questions} userId="nobody" />);
    expect(markup).toContain('Claim a question in <a href="#analysis-all">All questions</a> to answer it paper by paper.');
  });
});

describe("a question's link", () => {
  it("leads from the queue and every view to the question's root", () => {
    const root = (id: string) => `href="/topics/t1/topic-analysis/questions/${id}"`;
    const queue = markupOf(<MyQueue topicId="t1" questions={questions} userId="u1" />);
    expect(queue).toContain(root("q2"));
    expect(queue).toContain(root("q3"));
    for (const initialView of ["category", "status", "person"] as const) {
      const markup = markupOf(
        <AllQuestions topicId="t1" questions={questions} people={people} userId="u1" initialView={initialView} />,
      );
      expect(markup).toContain(root("q2"));
      expect(markup).toContain(root("q3"));
    }
  });
});
