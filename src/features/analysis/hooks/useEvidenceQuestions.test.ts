import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { evidenceQuestionsQuery } from "./useEvidenceQuestions";

describe("evidenceQuestionsQuery", () => {
  it("reads no questions while the Client serves none", async () => {
    const client = new QueryClient();
    await expect(client.fetchQuery(evidenceQuestionsQuery("t1"))).resolves.toEqual([]);
  });
});
