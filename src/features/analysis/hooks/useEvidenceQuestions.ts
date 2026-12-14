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

// Neighbour change: protocol's `unavailable()` could take 501 too, and its
// `NotAvailable` a message, so the two would serve every route not yet served.
/** Every review route answers 501 until the API's store holds the review. */
export const notServed = (error: unknown) => error instanceof ApiError && error.status === 501;

/** Claims or joins (`held`) or leaves each question for the caller, then reads the questions again. */
export function useSetHold(topicId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ questionIds, held }: { questionIds: readonly string[]; held: boolean }) =>
      Promise.all(questionIds.map((questionId) => apiClient.unsigned.setHold({ topicId, questionId, held }))),
    onSettled: () => client.invalidateQueries({ queryKey: evidenceQuestionsQuery(topicId).queryKey }),
  });
}

/** Why a claim or leave failed, in words. */
export function holdError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 501) return "Claiming is not available yet.";
    if (error.status === 403) return "Only the topic's members can claim questions.";
    if (error.status === 409) return "You have submitted this question, so you cannot leave it.";
  }
  return "We couldn't save that. Try again.";
}
