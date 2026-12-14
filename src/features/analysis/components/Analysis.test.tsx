import { ApiError, Prop_Type } from "@metacensus/library-api";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { useProps, createProp, useEvidenceQuestions } = vi.hoisted(() => ({
  useProps: vi.fn(),
  createProp: vi.fn(),
  useEvidenceQuestions: vi.fn(),
}));
vi.mock("../hooks/useEvidenceQuestions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../hooks/useEvidenceQuestions")>()),
  useEvidenceQuestions,
}));
vi.mock("@/features/members", () => ({
  useTopicMembers: () => ({ members: [] }),
  memberName: (m: { id: string }) => m.id,
  isMember: () => false,
}));
vi.mock("./GuidelineStatements", () => ({ default: () => null }));
vi.mock("@/hooks/useGetUserId", () => ({ useSelf: () => ({ data: { id: "u1" } }) }));
vi.mock("@/hooks/useProps", () => ({
  useProps,
  propsQuery: (topicId: string) => ({ queryKey: ["props", topicId] }),
}));
vi.mock("@/lib/routerLink", async () => (await import("@/features/topic-dashboard/queryFixtures")).routerLinkStub());
vi.mock("@/lib/apiClient", () => ({ apiClient: { createProp } }));

import { createQuestion } from "@/components/forms/CreateMetaAnalysisQuestion/CreateMetaAnalysisQuestion";
import Analysis from "./Analysis";

const loaded = (data: unknown[]) => ({
  data,
  isPending: false,
  isError: false,
  refetch: vi.fn(),
});

describe("Analysis", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useEvidenceQuestions.mockReturnValue(loaded([]));
  });

  it("heads the page, shows the topic's question and says no results are stored", () => {
    useProps.mockReturnValue(
      loaded([
        { id: "p1", type: Prop_Type.Unspecified, description: "Other prop" },
        {
          id: "p2",
          type: Prop_Type.TopicQuestion,
          description: "Does X reduce Y?",
        },
      ]),
    );
    const markup = renderToStaticMarkup(<Analysis topicId="t1" />);
    expect(markup).toMatch(/<h1[^>]*>Analysis<\/h1>/);
    expect(markup).toContain("Does X reduce Y?");
    expect(markup).not.toContain("Other prop");
    expect(markup).not.toContain("<form");
    expect(markup).toContain("Results across the papers appear here once their analyses are run.");
  });

  it("links to the Workbench", () => {
    useProps.mockReturnValue(loaded([]));
    const markup = renderToStaticMarkup(<Analysis topicId="t1" />);
    expect(markup).toMatch(/<a [^>]*href="\/topics\/t1\/topic-workbench"[^>]*>Open the Workbench<\/a>/);
  });

  it("says there are no evidence questions in All questions and My queue", () => {
    useProps.mockReturnValue(loaded([]));
    const markup = renderToStaticMarkup(<Analysis topicId="t1" />);
    expect(markup).toContain("All questions");
    expect(markup).toContain("you claim one to answer it paper by paper.");
    expect(markup).toContain("My queue");
    expect(markup).toContain("Claim a question in All questions to answer it paper by paper.");
  });

  it("says evidence questions are not available yet, with no Try again, when the review routes answer unavailable", () => {
    useProps.mockReturnValue(loaded([]));
    useEvidenceQuestions.mockReturnValue({
      data: undefined,
      error: new ApiError("GET", "/topic/t1/question", 503, JSON.stringify({ error: "", code: "unavailable" })),
      isPending: false,
      isError: true,
      refetch: vi.fn(),
    });
    const markup = renderToStaticMarkup(<Analysis topicId="t1" />);
    expect(markup).toContain("Evidence questions are not available yet.");
    expect(markup).not.toContain("could not be loaded");
    expect(markup).not.toContain("Try again");
  });

  it("says only members see the questions, with no Try again, when the read answers 403 not_member", () => {
    useProps.mockReturnValue(loaded([]));
    useEvidenceQuestions.mockReturnValue({
      data: undefined,
      error: new ApiError("GET", "/topic/t1/question", 403, JSON.stringify({ error: "", code: "not_member" })),
      isPending: false,
      isError: true,
      refetch: vi.fn(),
    });
    const markup = renderToStaticMarkup(<Analysis topicId="t1" />);
    expect(markup.match(/Only this topic&#x27;s members can see its evidence questions\./g)).toHaveLength(3);
    expect(markup).not.toContain("could not be loaded");
    expect(markup).not.toContain("Try again");
  });

  it("keeps Try again on a transient failure the server codes", () => {
    useProps.mockReturnValue(loaded([]));
    useEvidenceQuestions.mockReturnValue({
      data: undefined,
      error: new ApiError("GET", "/topic/t1/question", 500, JSON.stringify({ error: "", code: "internal" })),
      isPending: false,
      isError: true,
      refetch: vi.fn(),
    });
    const markup = renderToStaticMarkup(<Analysis topicId="t1" />);
    expect(markup).toContain("The evidence questions could not be loaded.");
    expect(markup).toContain("Try again");
  });

  it("shows the question form in place when there is no question", () => {
    useProps.mockReturnValue(loaded([]));
    const markup = renderToStaticMarkup(<Analysis topicId="t1" />);
    expect(markup).toContain("<form");
    expect(markup).toContain("Meta Analysis Question");
    expect(markup).toContain("What the papers found");
  });
});

describe("createQuestion", () => {
  it("writes the statement as the topic's question", async () => {
    createProp.mockResolvedValue({});
    await createQuestion("t1", "Does X reduce Y?");
    expect(createProp).toHaveBeenCalledWith({
      topicId: "t1",
      content: {
        topicId: "t1",
        type: Prop_Type.TopicQuestion,
        description: "Does X reduce Y?",
      },
    });
  });
});
