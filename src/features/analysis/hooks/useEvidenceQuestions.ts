import { queryOptions, useQuery } from "@tanstack/react-query";
import type { EvidenceQuestion } from "../model/evidenceQuestion";

/** A topic's evidence questions. The Client serves none yet, so the read is the empty list; the released route replaces this queryFn. */
export const evidenceQuestionsQuery = (topicId: string) =>
  queryOptions({
    queryKey: ["evidence-questions", topicId],
    queryFn: async (): Promise<EvidenceQuestion[]> => [], // library-api#271
  });

export const useEvidenceQuestions = (topicId: string) => useQuery(evidenceQuestionsQuery(topicId));
