"use client";

import { useMemo } from "react";
import { queryOptions, useQueries, useQuery } from "@tanstack/react-query";
import type { Result } from "@metacensus/library-api";
import { apiClient } from "@/lib/apiClient";
import { fetchReviewSets, reviewIndexFromSets, reviewTasksFromSets } from "../data/api-units";
import { reviewTasksFromIndex } from "../model/reviewTasks";

/** A run's sets and results never change once it completes. */
const stored = { staleTime: Infinity, retry: false } as const;

const reviewSetsQuery = (topicId: string, runId: string) =>
  queryOptions({
    queryKey: ["reviewer-workspace", runId, "review-sets"],
    queryFn: () => fetchReviewSets(topicId, runId),
    ...stored,
  });

/** About six reads at once, the browser's own limit per origin. */
const RESULT_READS = 6;
let reading = 0;
const waiting: (() => void)[] = [];
async function limited<T>(read: () => Promise<T>): Promise<T> {
  if (reading >= RESULT_READS) await new Promise<void>((go) => waiting.push(go));
  reading += 1;
  try {
    return await read();
  } finally {
    reading -= 1;
    waiting.shift()?.();
  }
}

const paperResultQuery = (topicId: string, runId: string, paperId: string) =>
  queryOptions({
    queryKey: ["reviewer-workspace", runId, "result", paperId],
    queryFn: () =>
      limited(async (): Promise<Result | null> => {
        const [summary] = await apiClient.listResults({ topicId, runId, paperId });
        return summary
          ? apiClient.unsigned.getResult({ topicId, runId, resultId: summary.id })
          : null;
      }),
    ...stored,
  });

type Status = { isPending: boolean; isError: boolean };

/** Stable, so useQueries keeps its result between renders. */
const combineResults = (reads: { isPending: boolean; isError: boolean; data?: Result | null }[]) => ({
  isPending: reads.some((r) => r.isPending),
  isError: reads.some((r) => r.isError),
  data: reads.flatMap((r) => (r.data ? [[r.data.paperId, r.data] as const] : [])),
});

/** The run's review index, built once its sets and every paper's result are read. */
export function useReviewIndex(topicId: string, runId: string | null) {
  const sets = useQuery({
    ...reviewSetsQuery(topicId, runId ?? "unresolved"),
    enabled: runId !== null,
  });
  const paperIds = useMemo(
    () => [...new Set((sets.data ?? []).map((s) => s.paperId).filter(Boolean))],
    [sets.data]
  );
  const results = useQueries({
    queries: paperIds.map((paperId) => paperResultQuery(topicId, runId ?? "", paperId)),
    combine: combineResults,
  });
  const index = useMemo(
    () =>
      runId && sets.data && !results.isPending
        ? reviewIndexFromSets(runId, sets.data, new Map(results.data))
        : null,
    [runId, sets.data, results.isPending, results.data]
  );
  const tasks = useMemo(() => (index ? reviewTasksFromIndex(index) : null), [index]);
  const query: Status = {
    isPending: sets.isPending || results.isPending,
    isError: sets.isError || results.isError,
  };
  return { query, index, tasks };
}

/** One paper's task document, from the same cached sets and result. */
export function useReviewTasksDocument(
  topicId: string,
  runId: string | null,
  paperId: string | null
) {
  const enabled = runId !== null && paperId !== null;
  const sets = useQuery({ ...reviewSetsQuery(topicId, runId ?? "unresolved"), enabled });
  const result = useQuery({
    ...paperResultQuery(topicId, runId ?? "", paperId ?? "none"),
    enabled,
  });
  const data = useMemo(
    () =>
      paperId && sets.data && result.data
        ? reviewTasksFromSets(paperId, sets.data, result.data)
        : undefined,
    [paperId, sets.data, result.data]
  );
  return {
    data,
    isPending: sets.isPending || result.isPending,
    isError: sets.isError || result.isError,
  };
}
