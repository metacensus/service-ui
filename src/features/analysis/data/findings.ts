import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { Run } from "@metacensus/library-api";
import { retryUnlessRefused, reviewSetsQuery } from "@/features/extraction";
import { latestFinished } from "../model/findings";

/** Ten minutes, as a run may have finished since; each run's sets are read through the shared query no staler. */
const STALE = 10 * 60_000;

export const finishedRunQuery = (queryClient: QueryClient, topicId: string, runs: Run[]) =>
  queryOptions({
    queryKey: ["analysis-finished-run", topicId, runs.map((r) => r.id)],
    queryFn: () => latestFinished(runs, (runId) => queryClient.fetchQuery({ ...reviewSetsQuery(topicId, runId), staleTime: STALE })),
    staleTime: STALE,
    retry: retryUnlessRefused,
  });
