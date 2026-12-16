import { queryOptions } from "@tanstack/react-query";
import type { Run } from "@metacensus/library-api";
import { apiClient } from "@/lib/apiClient";
import { retryUnlessRefused } from "@/features/workbench";
import { latestFinished } from "../model/findings";

/** A finished run's records are its last; a page reads them once per visit. */
const stored = { staleTime: Infinity, retry: retryUnlessRefused } as const;

/** The topic's latest finished run and its review sets, keyed by the runs it chose among. */
export const finishedRunQuery = (topicId: string, runs: Run[]) =>
  queryOptions({
    queryKey: ["analysis-finished-run", topicId, runs.map((r) => r.id)],
    queryFn: () => latestFinished(runs, (runId) => apiClient.unsigned.listReviewSets({ topicId, runId })),
    ...stored,
  });

/** Members judge a run's items after it finishes, so judgments are read fresh. */
export const judgmentsQuery = (topicId: string, runId: string) =>
  queryOptions({
    queryKey: ["analysis-judgments", topicId, runId],
    queryFn: () => apiClient.unsigned.listJudgments({ topicId, runId }),
    retry: retryUnlessRefused,
  });
