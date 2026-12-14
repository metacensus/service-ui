import { ApiError, type Question } from "@metacensus/library-api";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/apiClient";

/** A topic's evidence questions, in the topic's order. */
export const evidenceQuestionsQuery = (topicId: string) =>
  queryOptions({
    queryKey: ["evidence-questions", topicId],
    queryFn: (): Promise<Question[]> => apiClient.unsigned.listQuestions({ topicId }),
  });

export const useEvidenceQuestions = (topicId: string) => useQuery(evidenceQuestionsQuery(topicId));

/** A review route answers 503 `unavailable` until the API's store holds the review. */
export const notServed = (error: unknown) => error instanceof ApiError && error.failure?.code === "unavailable";

export function useSetHold(topicId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ questionIds, held }: { questionIds: readonly string[]; held: boolean }) =>
      Promise.all(questionIds.map((questionId) => apiClient.unsigned.setHold({ topicId, questionId, held }))),
    onSettled: () => client.invalidateQueries({ queryKey: evidenceQuestionsQuery(topicId).queryKey }),
  });
}

export const HOLD_WORDS = {
  unavailable: "Claiming is not available yet.",
  fallback: "We couldn't save that. Try again.",
};
