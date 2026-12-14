import { queryOptions, useQuery, type UseQueryResult } from "@tanstack/react-query";
import type { Run } from "@metacensus/library-api";
import { apiClient } from "@/lib/apiClient";
import { useSearchParams } from "@/lib/next-navigation-compat";
import { papersQuery } from "@/features/papers";
import { readRunResults, resultsIndex, resultsPapers, selectRun, type RunResultsData } from "./runModel";

/** A run's results are stored once, so a page reads them once per visit rather than again on focus. */
const cached = { staleTime: 10 * 60_000, refetchOnWindowFocus: false } as const;

/** The one read of the topic's runs that the run picker, the Results tab, the index and each paper's page share. */
export const runsQuery = (topicId: string) =>
  queryOptions({
    queryKey: ["extraction-runs", topicId],
    queryFn: () => apiClient.unsigned.listRuns({ topicId }),
    ...cached,
  });

/** The `run` search param that names the chosen run; absent, the latest is chosen. */
const RUN_PARAM = "run";

/** The search a link carries to keep the chosen run: empty for the latest. */
export const runSearch = (runId?: string) => (runId ? `?${new URLSearchParams({ [RUN_PARAM]: runId })}` : "");

/** The run the URL's `run` names, or the topic's latest; `null` when the topic has none, or none by that id. */
export function useSelectedRun(topicId: string): UseQueryResult<Run | null> {
  const runId = useSearchParams().get(RUN_PARAM) ?? undefined;
  return useQuery({ ...runsQuery(topicId), select: (runs) => selectRun(runs, runId) });
}

/** The `run` param as the URL holds it, for links that carry it along. */
export const useRunParam = () => useSearchParams().get(RUN_PARAM) ?? undefined;

/** A read that waits on the chosen run: the run's state until it names one, then the read's; `none` for a topic without it. */
function afterRun<T>(run: UseQueryResult<Run | null>, read: UseQueryResult<T>, none: T) {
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
      ids.refetch();
      void papers.refetch();
    },
  };
}

/** One paper's results from the chosen run; `null` for a topic with no run. */
export function useRunResults(topicId: string, paperId: string) {
  const run = useSelectedRun(topicId);
  const results = useQuery({
    queryKey: ["extraction-paper-results", topicId, run.data?.id, paperId],
    queryFn: () => readRunResults(apiClient, topicId, run.data!, paperId),
    enabled: !!run.data,
    ...cached,
  });
  return afterRun<RunResultsData | null>(run, results, null);
}
