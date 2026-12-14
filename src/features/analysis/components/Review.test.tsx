import type { PdfMark, PdfTarget } from "@metacensus/library-ui/pdf";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentProps, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type ButtonProps = ComponentProps<"button">;
type MenuProps = { trigger: ReactNode; onAction?: (id: string) => void };

const { getPaper, listQuestions, navigate, seen } = vi.hoisted(() => ({
  getPaper: vi.fn(),
  listQuestions: vi.fn(),
  navigate: vi.fn(),
  // A server render runs no handler: the elements' props are kept to call.
  seen: { buttons: [] as ButtonProps[], menus: [] as MenuProps[] },
}));
vi.mock("@/lib/apiClient", () => ({ apiClient: { getPaper, unsigned: { listQuestions } } }));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => navigate,
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
  Navigate: ({ to, params }: { to: string; params: Record<string, string> }) => (
    <a data-navigate={to.replace(/\$(\w+)/g, (_, key: string) => params[key]!)} />
  ),
}));
vi.mock("@metacensus/library-ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@metacensus/library-ui")>();
  return {
    ...actual,
    Button: (props: ComponentProps<typeof actual.Button>) => {
      seen.buttons.push(props as ButtonProps);
      return <actual.Button {...props} />;
    },
    Menu: (props: ComponentProps<typeof actual.Menu<string>>) => {
      seen.menus.push(props as MenuProps);
      return <actual.Menu {...props} />;
    },
  };
});
// pdf.js needs a browser; the stub lists the marks it is given and its target.
vi.mock("@metacensus/library-ui/pdf", () => ({
  PdfReader: ({ marks, target }: { marks: PdfMark[]; target?: PdfTarget }) => (
    <ul data-testid="reader" data-target={target && "mark" in target ? target.mark : ""}>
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
import { choose, type Choices, type CriterionAnswer, type QuestionCriteria } from "../model/review";
import { evidenceQuestionsQuery } from "../hooks/useEvidenceQuestions";
import { criteria, data, grades, ordered, question } from "../model/fixtures";
import { OpenWalkPage } from "./OpenWalk";
import { OverallStep, OverallStepPage } from "./OverallStep";
import { PaperStep, PaperStepPage } from "./PaperStep";
import { Held, QuestionReview } from "./QuestionReview";

const heading = { title: "Clopidogrel and CYP2C19", authors: "Ada Smith", year: "2021" };

const button = (label: string) => {
  const found = [...seen.buttons].reverse().find((props) => props.children === label);
  if (!found) throw new Error(`no button ${label}`);
  return found;
};
const click = (label: string) =>
  button(label).onClick?.({ preventDefault: () => {} } as Parameters<NonNullable<ButtonProps["onClick"]>>[0]);

beforeEach(() => {
  vi.clearAllMocks();
  seen.buttons = [];
  seen.menus = [];
});

const step = (
  choices: Choices,
  index: number,
  paperId = "papr:1",
  more: Partial<ComponentProps<typeof PaperStep>> = {},
) =>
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
      onShow={() => {}}
      {...more}
    />,
  );

const answered = (paperIds: readonly string[]): Choices => {
  let choices: Choices = {};
  for (const paperId of paperIds)
    for (const c of ordered) choices = choose(choices, paperId, c.criterionId, c.options[0].value);
  return choices;
};

const disabledSubmit = (html: string) => /<button[^>]*type="submit"[^>]*disabled/.test(html);

describe("PaperStep", () => {
  it("jumps to the criterion the menu names", () => {
    const onJump = vi.fn();
    step({}, 0, "papr:1", { onJump });
    seen.menus.at(-1)?.onAction?.("2");
    expect(onJump).toHaveBeenCalledWith(2);
  });

  it("asks the PDF to show a value's evidence, and points the reader at it", () => {
    const onShow = vi.fn();
    step({}, 0, "papr:1", { onShow });
    click("Show in the PDF");
    expect(onShow).toHaveBeenCalledWith("pelm:genotyped#0");
    expect(step({}, 0, "papr:1", { shown: { mark: "pelm:genotyped#0", jump: 1 } })).toContain(
      'data-target="pelm:genotyped#0"',
    );
  });

  it("steps where Next leads", () => {
    const onStep = vi.fn();
    step(choose({}, "papr:1", "crit:bias", "low"), 0, "papr:1", { onStep });
    click("Next");
    expect(onStep).toHaveBeenCalledWith({ to: "criterion", index: 1 });
  });

  it("says when the paper is not among the question's papers", () => {
    const html = step({}, 0, "papr:9");
    expect(html).toContain("not among the question");
    expect(html).not.toContain("Next paper");
  });

  it("shows the paper, its count, the question and its data beside the PDF", () => {
    const html = step({}, 0);
    expect(html).toContain("Paper 1 of 2");
    expect(html).toContain("Clopidogrel and CYP2C19");
    expect(html).toContain("Ada Smith · 2021");
    expect(html).toContain(question.text);
    expect(html).toContain("Patients genotyped");
    expect(html).toContain("<li>Patients genotyped</li>");
  });

  it("asks the priors first, one at a time, and lets an optional one stay blank", () => {
    const html = step({}, 0);
    expect(html).toContain("Question 1 of 3");
    expect(html).toContain("Risk of selection bias");
    expect(html).not.toContain("Does the paper report a changed response?");
    expect(disabledSubmit(html)).toBe(false);
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*>Next<\/button>/);
  });

  it("holds Next on a required criterion until it is answered", () => {
    const blank = step({}, 2);
    expect(disabledSubmit(blank)).toBe(true);
    expect(blank).toContain("Answer this question to go on.");
    expect(disabledSubmit(step(choose({}, "papr:1", "crit:own", "yes"), 2))).toBe(false);
  });

  it("shows the answer a member gave", () => {
    expect(step(choose({}, "papr:1", "crit:bias", "low"), 0)).toMatch(/<input[^>]*checked=""[^>]*value="low"/);
  });

  it("asks the question's own sub-question last, then leads to the next paper", () => {
    const html = step(answered(["papr:1"]), 2);
    expect(html).toContain("Question 3 of 3");
    expect(html).toContain("Does the paper report a changed response?");
    expect(html).toContain("Next paper");
  });

  it("leads from the last paper to the overall answer", () => {
    expect(step(answered(question.paperIds), 2, "papr:2")).toContain("Answer the question overall");
  });

  it("names the criteria jump menu by the current one and its count only", () => {
    const html = step({}, 1);
    expect(html).toMatch(/<button[^>]*>Question 2 of 3/);
    expect(html).not.toContain("Paper 2 of 2");
  });

  it("says when the question's criteria or the PDF are not served", () => {
    const html = step({}, 0, "papr:1", { question: null, criteria: null, data: null, source: null });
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

  it("names what is still to give", () => {
    expect(overall({})).toContain("Still to give: answers on 2 papers, an evidence level, its reason.");
  });

  it("leaves a paper's optional criteria out of what is to give", () => {
    const required = choose({}, "papr:1", "crit:own", "yes");
    expect(overall(choose(required, "papr:2", "crit:own", "yes"))).toContain("Still to give: an evidence level, its reason.");
  });

  it("says when it is ready to submit", () => {
    expect(overall(answered(question.paperIds), { gradeId: "grade:strong", reason: "Three trials agree." })).toContain(
      "Ready to submit.",
    );
  });
});

describe("the review's pages, while no route serves the review", () => {
  // Each query runs its own queryFn, as the page would.
  const filled = async () => {
    listQuestions.mockResolvedValue([]);
    getPaper.mockResolvedValue({
      topicId: "topc:1",
      publicationId: "pub:1",
      publication: { title: "Clopidogrel and CYP2C19", authors: [], published: "2021" },
    });
    const client = new QueryClient();
    client.setQueryData(["user-self"], { id: "u1" });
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
    client.setQueryData(evidenceQuestionsQuery("topc:1").queryKey, [question]);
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

  it("goes to the next paper, then the overall answer, once a paper is answered", () => {
    const client = new QueryClient();
    client.setQueryData(evidenceQuestionsQuery("topc:1").queryKey, [question]);
    client.setQueryData(criteriaQuery("topc:1", "evq:1").queryKey, criteria);
    const choices = answered(question.paperIds);
    const walk = (paperId: string) =>
      renderToStaticMarkup(
        <QueryClientProvider client={client}>
          <Held topicId="topc:1" questionId="evq:1" initialChoices={choices} initialOverall={{ gradeId: null, reason: "" }}>
            <PaperStepPage paperId={paperId} />
          </Held>
        </QueryClientProvider>,
      );

    walk("papr:1");
    click("Next paper");
    expect(navigate).toHaveBeenCalledWith({
      to: "/topics/$topicId/topic-analysis/questions/$questionId/papers/$paperId",
      params: { topicId: "topc:1", questionId: "evq:1", paperId: "papr:2" },
    });

    walk("papr:2");
    click("Answer the question overall");
    expect(navigate).toHaveBeenLastCalledWith({
      to: "/topics/$topicId/topic-analysis/questions/$questionId/answer",
      params: { topicId: "topc:1", questionId: "evq:1" },
    });
  });
});

describe("OpenWalkPage", () => {
  const opens = (choices: Choices, served: QuestionCriteria | null = criteria) => {
    const client = new QueryClient();
    client.setQueryData(evidenceQuestionsQuery("topc:1").queryKey, [question]);
    client.setQueryData(criteriaQuery("topc:1", "evq:1").queryKey, served);
    return renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <Held topicId="topc:1" questionId="evq:1" initialChoices={choices} initialOverall={{ gradeId: null, reason: "" }}>
          <OpenWalkPage />
        </Held>
      </QueryClientProvider>,
    );
  };
  const walk = "/topics/topc:1/topic-analysis/questions/evq:1";

  it("opens at the first paper with a criterion open", () => {
    expect(opens({})).toContain(`data-navigate="${walk}/papers/papr:1"`);
    expect(opens(answered(["papr:1"]))).toContain(`data-navigate="${walk}/papers/papr:2"`);
  });

  it("opens at the overall answer once every paper is done", () => {
    expect(opens(answered(question.paperIds))).toContain(`data-navigate="${walk}/answer"`);
  });

  it("says the criteria are not set while none are served", () => {
    const html = opens({}, null);
    expect(html).toContain("criteria are not set yet.");
    expect(html).not.toContain("data-navigate");
  });
});

describe("QuestionReview", () => {
  const walk = (answers: CriterionAnswer[]) => {
    const client = new QueryClient();
    client.setQueryData(["user-self"], { id: "u1" });
    client.setQueryData(evidenceQuestionsQuery("topc:1").queryKey, [question]);
    client.setQueryData(criteriaQuery("topc:1", "evq:1").queryKey, criteria);
    client.setQueryData(answersQuery("topc:1", "evq:1").queryKey, answers);
    client.setQueryData(overallAnswerQuery("topc:1", "evq:1").queryKey, null);
    return renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <QuestionReview topicId="topc:1" questionId="evq:1">
          <PaperStepPage paperId="papr:1" />
        </QuestionReview>
      </QueryClientProvider>,
    );
  };
  const answer = (userId: string, value: string): CriterionAnswer => ({
    questionId: "evq:1",
    paperId: "papr:1",
    criterionId: "crit:bias",
    userId,
    value,
    evidence: [],
  });

  it("holds the member's own answer", () => {
    expect(walk([answer("u1", "low")])).toContain("Question 2 of 3");
  });

  it("never lets another member's answer reach the walk", () => {
    expect(walk([answer("u2", "high")])).toContain("Question 1 of 3");
  });
});
