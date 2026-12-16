import { queryOptions, useQuery, type UseQueryResult } from "@tanstack/react-query";
import type { Run } from "@metacensus/library-api";
import { apiClient } from "@/lib/apiClient";
import { useSearchParams } from "@/lib/next-navigation-compat";
import { papersQuery } from "@/features/papers";
import { readPaperResult, resultsIndex, resultsPapers, runResultsData, selectRun, type RunResultsData } from "./runModel";

/** A run's results are stored once, so a page reads them once per visit rather than again on focus. */
const cached = { staleTime: 10 * 60_000, refetchOnWindowFocus: false } as const;

/** The one read of the topic's runs that the run picker, the Results tab, the index and each paper's page share. */
export const runsQuery = (topicId: string) =>
  queryOptions({
    queryKey: ["extraction-runs", topicId],
    queryFn: () => apiClient.unsigned.listRuns({ topicId }),
    ...cached,
  });

const RUN_PARAM = "run";

const SORT_PARAM = "sort";

export type TitleSort = "ascending" | "descending";

/** The search a link carries to keep the chosen run, empty for the latest, and the order of the results index's titles. */
export const runSearch = (runId?: string, sort?: TitleSort) => {
  const params = new URLSearchParams();
  if (runId) params.set(RUN_PARAM, runId);
  if (sort) params.set(SORT_PARAM, sort);
  return params.size > 0 ? `?${params}` : "";
};

export const useRunParam = () => useSearchParams().get(RUN_PARAM) ?? undefined;

/** The order the member chose for the index's titles; `undefined` keeps the run's own. */
export const useSortParam = (): TitleSort | undefined => {
  const sort = useSearchParams().get(SORT_PARAM);
  return sort === "ascending" || sort === "descending" ? sort : undefined;
};

/** The run the URL's `run` names, or the topic's latest; `null` when the topic has none, or none by that id. */
export function useSelectedRun(topicId: string): UseQueryResult<Run | null> {
  const runId = useRunParam();
  return useQuery({ ...runsQuery(topicId), select: (runs) => selectRun(runs, runId) });
}

type Read<T> = Pick<UseQueryResult<T>, "data" | "error" | "isPending"> & { refetch: () => Promise<unknown> };

/** A read that waits on the chosen run: the run's state until it names one, then the read's; `none` for a topic without it. */
function afterRun<T>(run: UseQueryResult<Run | null>, read: Read<T>, none: T) {
  const from = run.data ? read : run;
  return {
    data: run.data === null ? none : read.data,
    error: from.error,
    isPending: run.data !== null && from.isPending,
    refetch: () => void from.refetch(),
  };
}

/** The papers the chosen run holds results for; empty for a topic with no run. */
export function useResultsPapers(topicId: string) {
  const run = useSelectedRun(topicId);
  const runId = run.data?.id ?? "";
  const papers = useQuery({
    queryKey: ["extraction-results-papers", topicId, runId],
    queryFn: () => resultsPapers(apiClient, topicId, runId),
    enabled: runId !== "",
    ...cached,
  });
  return afterRun(run, papers, []);
}

/** The papers with results, titled; pending until both the results and the topic's papers are read. */
export function useResultsIndex(topicId: string) {
  const ids = useResultsPapers(topicId);
  const papers = useQuery(papersQuery(topicId));
  return {
    data: ids.data && papers.data && resultsIndex(ids.data, papers.data),
    error: ids.error ?? papers.error,
    isPending: ids.isPending || papers.isPending,
    refetch: () => {
      void ids.refetch();
      void papers.refetch();
    },
  };
}

/** One read of megabytes per run; every paper's page shares it. */
export const reviewSetsQuery = (topicId: string, runId: string) =>
  queryOptions({
    queryKey: ["extraction-review-sets", topicId, runId],
    queryFn: () => apiClient.unsigned.listReviewSets({ topicId, runId }),
    staleTime: Infinity,
    gcTime: 30 * 60_000,
  });

/** One paper's results from the chosen run; `null` for a topic with no run. */
export function useRunResults(topicId: string, paperId: string) {
  const run = useSelectedRun(topicId);
  const runId = run.data?.id ?? "";
  const result = useQuery({
    queryKey: ["extraction-paper-results", topicId, runId, paperId],
    queryFn: () => readPaperResult(apiClient, topicId, runId, paperId),
    enabled: runId !== "",
    ...cached,
  });
  const sets = useQuery({ ...reviewSetsQuery(topicId, runId), enabled: runId !== "" });
  const read = {
    data: run.data && result.isSuccess && sets.isSuccess ? runResultsData(run.data, result.data, sets.data, paperId) : undefined,
    error: result.error ?? sets.error,
    isPending: result.isPending || sets.isPending,
    refetch: () => Promise.all([result.refetch(), sets.refetch()]),
  };
  return afterRun<RunResultsData | null>(run, read, null);
}
