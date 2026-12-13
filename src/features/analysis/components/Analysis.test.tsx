import { Prop_Type } from "@metacensus/library-api";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { useProps, createProp } = vi.hoisted(() => ({
  useProps: vi.fn(),
  createProp: vi.fn(),
}));
vi.mock("@/hooks/useProps", () => ({
  useProps,
  propsQuery: (topicId: string) => ({ queryKey: ["props", topicId] }),
}));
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
  beforeEach(() => vi.clearAllMocks());

  it("shows the topic's question and says no results are stored", () => {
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
    expect(markup).toContain("Does X reduce Y?");
    expect(markup).not.toContain("Other prop");
    expect(markup).not.toContain("<form");
    expect(markup).toContain("stored for this topic yet.");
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
