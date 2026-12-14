import { queryOptions, useQueries, useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/apiClient";
import { isRefusal } from "@/features/analysis/model/refusal";
import { pickerRuns } from "@/features/extraction";
import { dataSetOf } from "./model";

export const retryUnlessRefused = (count: number, error: unknown) => !isRefusal(error) && count < 2;

export const runsQuery = (topicId: string) =>
  queryOptions({
    queryKey: ["runs", topicId],
    queryFn: () => apiClient.unsigned.listRuns({ topicId }),
    retry: retryUnlessRefused,
  });

export const resultsQuery = (topicId: string, runId: string) =>
  queryOptions({
    queryKey: ["run-results", topicId, runId],
    queryFn: () => apiClient.listResults({ topicId, runId }),
    retry: retryUnlessRefused,
  });

/** The topic's runs as data sets, in the run picker's order. A run's rows wait
 *  on its results, and are left out if they fail. */
export function useDataSets(topicId: string) {
  const runs = useQuery(runsQuery(topicId));
  const { named, earlier } = pickerRuns(runs.data ?? []);
  const ordered = [...named, ...earlier];
  const results = useQueries({ queries: ordered.map((run) => resultsQuery(topicId, run.id)) });
  return {
    dataSets: ordered.map((run, i) => dataSetOf(run, results[i]?.data)),
    isPending: runs.isPending,
    error: runs.error,
    refetch: () => void runs.refetch(),
  };
}
