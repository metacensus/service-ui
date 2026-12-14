import { ApiError } from "@metacensus/library-api";
import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { listQuestions } = vi.hoisted(() => ({ listQuestions: vi.fn() }));
vi.mock("@/lib/apiClient", () => ({ apiClient: { unsigned: { listQuestions } } }));

import { evidenceQuestionsQuery, holdError, notServed } from "./useEvidenceQuestions";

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

describe("holdError", () => {
  it.each([
    [apiError(501), "Claiming is not available yet."],
    [apiError(403), "Only the topic's members can claim questions."],
    [apiError(409), "You have submitted this question, so you cannot leave it."],
    [apiError(500), "We couldn't save that. Try again."],
    [new Error("boom"), "We couldn't save that. Try again."],
  ])("words %s", (error, words) => {
    expect(holdError(error)).toBe(words);
  });
});
