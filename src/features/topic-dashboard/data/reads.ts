import { judgmentsQuery, reviewSetsQuery, useSelectedRun } from "@/features/extraction";
import { resultsQuery } from "@/features/workbench";
import { useQueries, type QueryKey, type UseQueryOptions } from "@tanstack/react-query";
import { extractionSummary } from "../model";

/** `resultsQuery`'s retry rule types its error `unknown`, where `useQueries` reads `Error`. */
const asError = <T, K extends QueryKey>(options: UseQueryOptions<T, unknown, T, K>) => options as UseQueryOptions<T, Error, T, K>;

/** The topic's latest run through the Client: its papers' outcomes, result summaries, review sets and judgments. */
export const useExtraction = (topicId: string) => {
  const run = useSelectedRun(topicId);
  const runId = run.data?.id ?? "";
  const enabled = runId !== "";
  const [results, reviewSets, judgments] = useQueries({
    queries: [
      { ...asError(resultsQuery(topicId, runId)), enabled },
      { ...reviewSetsQuery(topicId, runId), enabled },
      { ...judgmentsQuery(topicId, runId), enabled },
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
