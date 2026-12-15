"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSelectedRun } from "@/features/extraction";
import { fetchManifest, fetchRunLabels } from "../data/api";
import { fetchDemoConfig } from "../data/snapshot";

export const reviewerWorkspaceQueryKeys = {
  run: (runId: string) => ["reviewer-workspace", runId] as const,
  manifest: (runId: string) =>
    ["reviewer-workspace", runId, "manifest"] as const,
  demoConfig: (runId: string) =>
    ["reviewer-workspace", runId, "demo-config"] as const,
  runLabels: (runId: string) =>
    ["reviewer-workspace", runId, "labels"] as const,
  reviewState: (runId: string, topicId: string) =>
    ["reviewer-workspace", runId, "review-state", topicId] as const,
  actions: (runId: string, topicId: string) =>
    ["reviewer-workspace", runId, "review-state", topicId, "actions"] as const,
  comments: (runId: string, topicId: string) =>
    [
      "reviewer-workspace",
      runId,
      "review-state",
      topicId,
      "comments",
    ] as const,
  actionHistory: (runId: string, topicId: string) =>
    [
      "reviewer-workspace",
      runId,
      "review-state",
      topicId,
      "action-history",
    ] as const,
  schemaIndex: (runId: string) =>
    ["reviewer-workspace", runId, "schema-index"] as const,
  workingSet: (runId: string, topicId: string) =>
    ["reviewer-workspace", runId, "working-set", topicId] as const,
};

export function useRunSnapshot(topicId: string) {
  const runId = useSelectedRun(topicId).data?.id ?? null;
  const queryClient = useQueryClient();
  const enabled = runId !== null;
  const queryRunId = runId ?? "unresolved";

  const manifestQuery = useQuery({
    queryKey: reviewerWorkspaceQueryKeys.manifest(queryRunId),
    queryFn: () => fetchManifest(queryClient, topicId, queryRunId),
    enabled,
  });

  const demoConfigQuery = useQuery({
    queryKey: reviewerWorkspaceQueryKeys.demoConfig(queryRunId),
    queryFn: () => fetchDemoConfig(queryRunId),
    enabled,
  });

  const runLabelsQuery = useQuery({
    queryKey: reviewerWorkspaceQueryKeys.runLabels(queryRunId),
    queryFn: () => fetchRunLabels(queryClient, topicId, queryRunId),
    enabled,
    // A failure settles at once: the page shows values as stored rather than waiting on retries.
    retry: false,
  });

  return {
    runId,
    manifestQuery,
    demoConfigQuery,
    runLabelsQuery,
  };
}
