import type { Run } from "@metacensus/library-api";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { apiClient } from "@/lib/apiClient";
import { useSearchParams } from "@/lib/next-navigation-compat";
import { newestRun } from "./runModel";

/** The run `runId` names, else the newest; null when none matches. */
export const selectRun = (runs: Run[], runId: string | null): Run | null =>
  (runId ? runs.find((r) => r.id === runId) : newestRun(runs)) ?? null;

/** The run the `run` search param names, else the topic's latest; null when the topic has none or none matches. */
export function useSelectedRun(topicId: string): UseQueryResult<Run | null> {
  const runId = useSearchParams().get("run");
  return useQuery({
    queryKey: ["runs", topicId],
    queryFn: () => apiClient.unsigned.listRuns({ topicId }),
    staleTime: 10 * 60_000,
    refetchOnWindowFocus: false,
    select: (runs) => selectRun(runs, runId),
  });
}

/** The search a link carries to keep its run: "" for the latest. */
export const runSearch = (runId?: string): string => (runId ? `?run=${encodeURIComponent(runId)}` : "");
