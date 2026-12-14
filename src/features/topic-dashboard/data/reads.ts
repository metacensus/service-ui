import { reviewerWorkspaceQueryKeys } from "@/features/reviewer-workspace/hooks/useRunSnapshot";
import { useExtractionSummary } from "@/features/reviewer-workspace/hooks/useExtractionSummary";
import { useQueryClient } from "@tanstack/react-query";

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
