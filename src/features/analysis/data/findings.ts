import { queryOptions } from "@tanstack/react-query";
import type { Run } from "@metacensus/library-api";
import { apiClient } from "@/lib/apiClient";
import { retryUnlessRefused } from "@/features/workbench";
import { latestFinished } from "../model/findings";

/** Stale after ten minutes, as a run may have finished since. */
export const finishedRunQuery = (topicId: string, runs: Run[]) =>
  queryOptions({
    queryKey: ["analysis-finished-run", topicId, runs.map((r) => r.id)],
    queryFn: () => latestFinished(runs, (runId) => apiClient.unsigned.listReviewSets({ topicId, runId })),
    staleTime: 10 * 60_000,
    retry: retryUnlessRefused,
  });
