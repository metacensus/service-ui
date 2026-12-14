import type { PdfMark } from "@metacensus/library-ui/pdf";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const { getPaper, getPublication } = vi.hoisted(() => ({
  getPaper: vi.fn(),
  getPublication: vi.fn(),
}));
vi.mock("@/lib/apiClient", () => ({ apiClient: { getPaper, unsigned: { getPublication } } }));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}));
// pdf.js needs a browser; the stub lists the marks it is given.
vi.mock("@metacensus/library-ui/pdf", () => ({
  PdfReader: ({ marks }: { marks: PdfMark[] }) => (
    <ul data-testid="reader">
      {marks.map((mark) => (
        <li key={mark.id}>{mark.label}</li>
      ))}
    </ul>
  ),
}));
vi.mock("@/features/pdf-reader", () => ({}));

import {
  answersQuery,
  criteriaQuery,
  gradesQuery,
  overallAnswerQuery,
  paperHeadingQuery,
  pdfSourceQuery,
  questionDataQuery,
  reviewQuestionQuery,
} from "../data/review";
import { choose, type Choices } from "../model/review";
import { criteria, data, grades, ordered, question } from "./fixtures";
import { OverallStep, OverallStepPage } from "./OverallStep";
import { PaperStep, PaperStepPage } from "./PaperStep";
import { Held, QuestionReview } from "./QuestionReview";

const heading = { title: "Clopidogrel and CYP2C19", authors: "Ada Smith", year: "2021" };

const step = (choices: Choices, index: number, paperId = "papr:1") =>
  renderToStaticMarkup(
    <PaperStep
      question={question}
      paperId={paperId}
      heading={heading}
      criteria={ordered}
      choices={choices}
      index={index}
      onChoose={() => {}}
      onJump={() => {}}
      onStep={() => {}}
      data={data}
      source={{ url: "/paper.pdf", sha256: "abc" }}
    />,
  );

const disabledSubmit = (html: string) => /<button[^>]*type="submit"[^>]*disabled/.test(html);

describe("PaperStep", () => {
  it("shows the paper, its count, the question and its data beside the PDF", () => {
    const html = step({}, 0);
    expect(html).toContain("Paper 1 of 2");
    expect(html).toContain("Clopidogrel and CYP2C19");
    expect(html).toContain("Ada Smith · 2021");
    expect(html).toContain(question.text);
    expect(html).toContain("Patients genotyped");
    expect(html).toContain("Show in the PDF");
    expect(html).toContain("<li>Patients genotyped</li>");
  });

  it("asks the priors first, one at a time, and holds Next until answered", () => {
    const html = step({}, 0);
    expect(html).toContain("Question 1 of 3");
    expect(html).toContain("Risk of selection bias");
    expect(html).not.toContain("Does the paper report a changed response?");
    expect(disabledSubmit(html)).toBe(true);
    expect(html).toContain("Answer this question to go on.");
  });

  it("makes Next the form's default once the criterion is answered", () => {
    const html = step(choose({}, "papr:1", "crit:bias", "low"), 0);
    expect(disabledSubmit(html)).toBe(false);
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*>Next<\/button>/);
    expect(html).toMatch(/<input[^>]*checked=""[^>]*value="low"/);
  });

  it("asks the question's own sub-question last, then leads to the next paper", () => {
    const html = step({}, 2);
    expect(html).toContain("Question 3 of 3");
    expect(html).toContain("Does the paper report a changed response?");
    expect(html).toContain("Next paper");
  });

  it("leads from the last paper to the overall answer", () => {
    expect(step({}, 2, "papr:2")).toContain("Answer the question overall");
  });

  it("names the criteria jump menu by the current one and its count only", () => {
    const html = step({}, 1);
    expect(html).toMatch(/<button[^>]*>Question 2 of 3/);
    expect(html).not.toContain("Paper 2 of 2");
  });

  it("says when the question's criteria or the PDF are not served", () => {
    const html = renderToStaticMarkup(
      <PaperStep
        question={null}
        paperId="papr:1"
        heading={heading}
        criteria={null}
        choices={{}}
        index={0}
        onChoose={() => {}}
        onJump={() => {}}
        onStep={() => {}}
        data={null}
        source={null}
      />,
    );
    expect(html).toContain("criteria are not set yet.");
    expect(html).toContain("PDF is not served yet.");
    expect(html).not.toContain("data-testid=\"reader\"");
  });
});

const overall = (choices: Choices, draft = { gradeId: null as string | null, reason: "" }) =>
  renderToStaticMarkup(
    <OverallStep
      topicId="topc:1"
      question={question}
      criteria={ordered}
      grades={grades}
      headings={{ "papr:1": heading }}
      choices={choices}
      onChoose={() => {}}
      overall={draft}
      onOverall={() => {}}
    />,
  );

describe("OverallStep", () => {
  it("asks for an evidence level and its reason", () => {
    const html = overall({});
    expect(html).toContain("Evidence level");
    expect(html).toContain("Consistent results from well-designed studies.");
    expect(html).toContain("Its reason");
  });

  it("lists the member's answers on every paper, each open to revision", () => {
    const html = overall(choose({}, "papr:1", "crit:own", "yes"));
    expect(html).toContain("Clopidogrel and CYP2C19");
    expect(html).toContain("papr:2");
    expect(html).toMatch(/<input[^>]*name="papr:1:crit:own" checked="" value="yes"/);
    expect(html).toMatch(/<input[^>]*name="papr:2:crit:own"/);
  });

  it("names what is still required", () => {
    expect(overall({})).toContain("Required, with no answer: answers on 2 papers, an evidence level, its reason.");
  });

  it("says when every answer is given", () => {
    let choices: Choices = {};
    for (const paperId of question.paperIds)
      for (const c of ordered) choices = choose(choices, paperId, c.criterionId, c.options[0].value);
    expect(overall(choices, { gradeId: "grade:strong", reason: "Three trials agree." })).toContain(
      "Every answer is given.",
    );
  });
});

describe("the review's pages, while no route serves the review", () => {
  // Each query runs its own queryFn, as the page would.
  const filled = async () => {
    getPaper.mockResolvedValue({ topicId: "topc:1", publicationId: "pub:1" });
    getPublication.mockResolvedValue({ title: "Clopidogrel and CYP2C19", authors: [], published: "2021" });
    const client = new QueryClient();
    await Promise.all([
      client.fetchQuery(reviewQuestionQuery("topc:1", "evq:1")),
      client.fetchQuery(criteriaQuery("topc:1", "evq:1")),
      client.fetchQuery(answersQuery("topc:1", "evq:1")),
      client.fetchQuery(overallAnswerQuery("topc:1", "evq:1")),
      client.fetchQuery(gradesQuery("topc:1")),
      client.fetchQuery(questionDataQuery("topc:1", "evq:1", "papr:1")),
      client.fetchQuery(pdfSourceQuery("topc:1", "papr:1")),
      client.fetchQuery(paperHeadingQuery("topc:1", "papr:1")),
    ]);
    return (page: ReactNode) =>
      renderToStaticMarkup(
        <QueryClientProvider client={client}>
          <QuestionReview topicId="topc:1" questionId="evq:1">
            {page}
          </QuestionReview>
        </QueryClientProvider>,
      );
  };

  it("shows the paper from the Client and the criteria's empty state", async () => {
    const html = (await filled())(<PaperStepPage paperId="papr:1" />);
    expect(html).toContain("Clopidogrel and CYP2C19");
    expect(html).toContain("criteria are not set yet.");
    expect(html).toContain("PDF is not served yet.");
    expect(html).not.toContain("Question 1 of");
  });

  it("shows the overall step's empty state", async () => {
    const html = (await filled())(<OverallStepPage />);
    expect(html).toContain("criteria are not set yet.");
    expect(html).not.toContain("Evidence level");
  });

  it("walks a question with the answers it holds", () => {
    const client = new QueryClient();
    client.setQueryData(reviewQuestionQuery("topc:1", "evq:1").queryKey, question);
    client.setQueryData(criteriaQuery("topc:1", "evq:1").queryKey, criteria);
    client.setQueryData(gradesQuery("topc:1").queryKey, grades);
    const html = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <Held
          topicId="topc:1"
          questionId="evq:1"
          initialChoices={choose({}, "papr:1", "crit:bias", "low")}
          initialOverall={{ gradeId: null, reason: "" }}
        >
          <PaperStepPage paperId="papr:1" />
        </Held>
      </QueryClientProvider>,
    );
    // The walk opens at the paper's first unanswered criterion.
    expect(html).toContain("Question 2 of 3");
    expect(html).toContain("Sample size adequate");
  });
});
