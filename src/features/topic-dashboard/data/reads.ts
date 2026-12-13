import { reviewerWorkspaceQueryKeys } from "@/features/reviewer-workspace/hooks/useRunSnapshot";
import { useExtractionSummary } from "@/features/reviewer-workspace/hooks/useExtractionSummary";
import { useFetchData } from "@/hooks/useFetchData";
import { routes } from "@/lib/routes";
import { useQueryClient } from "@tanstack/react-query";
import type { Paper } from "../../../../types/Paper";
import type { Protocol } from "../../../../types/Protocol";

// The reads the generated Client does not serve yet. Each goes when the contract declares its route.

/** The topic's protocol, or null when it has none; keyed as `TopicProtocolView` keys it, so they share one request. */
export const useProtocol = (topicId: string) =>
  useFetchData<undefined, Protocol | null>(routes.api.topicProtocol(topicId), [`topic-protocol-${topicId}`]);

/** The topic's papers with their stage and inclusion votes. */
export const usePapers = (topicId: string) => {
  const body = { topicId, page: 1, limit: 30 };
  return useFetchData<typeof body, Paper[]>(routes.api.paper, [`topics-papers-status-${topicId}`], "POST", body);
};

/** The ids of the props the signed-in user has voted on. */
export const useMyVotes = (topicId: string) =>
  useFetchData<undefined, string[]>(routes.api.topicMyVotes(topicId), [`topic-my-votes-${topicId}`], "GET");

/** The topic's extraction at a glance, with a retry that refetches the run's reads. */
export const useExtraction = (topicId: string) => {
  const queryClient = useQueryClient();
  const extraction = useExtractionSummary(topicId);
  const { runId } = extraction;
  return {
    ...extraction,
    refetch: () =>
      runId === null ? Promise.resolve() : queryClient.refetchQueries({ queryKey: reviewerWorkspaceQueryKeys.run(runId) }),
  };
};

export type Extraction = ReturnType<typeof useExtraction>;
