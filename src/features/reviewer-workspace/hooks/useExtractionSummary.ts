"use client";

import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSelectedRun } from "@/features/extraction";
import { fetchManifest } from "../data/api";
import { buildExtractionSummary } from "../model/extractionSummary";
import { useReviewIndex } from "./useReviewIndex";
import { useReviewState } from "./useReviewState";
import { reviewerWorkspaceQueryKeys } from "./useRunSnapshot";

/** The topic's extraction at a glance, from the same run, review index and
 *  review state the Extraction pages read. `runId` is null when the topic
 *  has no run. */
export function useExtractionSummary(topicId: string) {
  const runQuery = useSelectedRun(topicId);
  const runId = runQuery.data?.id ?? null;
  const queryClient = useQueryClient();
  const manifestQuery = useQuery({
    queryKey: reviewerWorkspaceQueryKeys.manifest(runId ?? "unresolved"),
    queryFn: () => fetchManifest(queryClient, topicId, runId!),
    enabled: runId !== null,
  });
  const { query: indexQuery, tasks } = useReviewIndex(topicId, runId);
  const { actions, reviewSeed, reviewSeedPending } = useReviewState(topicId, runId);

  const summary = useMemo(
    () =>
      tasks
        ? buildExtractionSummary({
            manifest: manifestQuery.data ?? null,
            tasks,
            actions,
            seed: reviewSeed,
          })
        : null,
    [tasks, manifestQuery.data, actions, reviewSeed]
  );

  return {
    runId,
    summary,
    isPending: runQuery.isPending || (runId !== null && (indexQuery.isPending || reviewSeedPending)),
    isError: runQuery.isError || indexQuery.isError,
  };
}
