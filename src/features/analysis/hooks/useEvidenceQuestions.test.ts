import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { listQuestions } = vi.hoisted(() => ({ listQuestions: vi.fn() }));
vi.mock("@/lib/apiClient", () => ({ apiClient: { unsigned: { listQuestions } } }));

import { evidenceQuestionsQuery } from "./useEvidenceQuestions";

describe("evidenceQuestionsQuery", () => {
  beforeEach(() => vi.clearAllMocks());

  it("reads the topic's questions from the Client", async () => {
    listQuestions.mockResolvedValue([{ id: "q1" }]);
    await expect(new QueryClient().fetchQuery(evidenceQuestionsQuery("t1"))).resolves.toEqual([{ id: "q1" }]);
    expect(listQuestions).toHaveBeenCalledWith({ topicId: "t1" });
  });
});
