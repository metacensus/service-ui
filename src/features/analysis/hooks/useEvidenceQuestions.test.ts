import { ApiError } from "@metacensus/library-api";
import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { listQuestions } = vi.hoisted(() => ({ listQuestions: vi.fn() }));
vi.mock("@/lib/apiClient", () => ({ apiClient: { unsigned: { listQuestions } } }));

import { evidenceQuestionsQuery, notServed } from "./useEvidenceQuestions";

describe("evidenceQuestionsQuery", () => {
  beforeEach(() => vi.clearAllMocks());

  it("reads the topic's questions from the Client", async () => {
    listQuestions.mockResolvedValue([{ id: "q1" }]);
    await expect(new QueryClient().fetchQuery(evidenceQuestionsQuery("t1"))).resolves.toEqual([{ id: "q1" }]);
    expect(listQuestions).toHaveBeenCalledWith({ topicId: "t1" });
  });
});

const apiError = (status: number) => new ApiError("GET", "/topic/t1/question", status, "");

describe("notServed", () => {
  it("is true for a 501 and for nothing else", () => {
    expect(notServed(apiError(501))).toBe(true);
    expect(notServed(apiError(503))).toBe(false);
    expect(notServed(new Error("boom"))).toBe(false);
  });
});
