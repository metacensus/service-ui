import { useSelectedRun } from "@/features/extraction";
import { apiClient } from "@/lib/apiClient";
import { useQueries } from "@tanstack/react-query";
import { extractionSummary } from "../model";

/** The topic's latest run through the Client: its papers' outcomes, result summaries, review sets and judgments. */
export const useExtraction = (topicId: string) => {
  const run = useSelectedRun(topicId);
  const runId = run.data?.id ?? "";
  const enabled = runId !== "";
  const [results, reviewSets, judgments] = useQueries({
    queries: [
      { queryKey: ["dashboard-run-results", topicId, runId], queryFn: () => apiClient.listResults({ topicId, runId }), enabled },
      { queryKey: ["dashboard-run-review-sets", topicId, runId], queryFn: () => apiClient.unsigned.listReviewSets({ topicId, runId }), enabled },
      { queryKey: ["dashboard-run-judgments", topicId, runId], queryFn: () => apiClient.unsigned.listJudgments({ topicId, runId }), enabled },
    ],
  });
  const reads = [results, reviewSets, judgments];
  const hasRun = run.isSuccess && run.data !== null;
  const summary =
    run.data && results.data && reviewSets.data && judgments.data
      ? extractionSummary(run.data, results.data, reviewSets.data, judgments.data)
      : null;
  return {
    runId: run.data?.id ?? null,
    hasRun,
    summary,
    isPending: run.isPending || (enabled && reads.some((read) => read.isPending)),
    isError: run.isError || reads.some((read) => read.isError),
    refetch: async () => {
      await Promise.all([run, ...(enabled ? reads : [])].map((read) => read.refetch()));
    },
  };
};

export type Extraction = ReturnType<typeof useExtraction>;
