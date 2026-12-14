import { queryOptions, useQueries, useQuery } from "@tanstack/react-query";
import type { Result, Run } from "@metacensus/library-api";
import { apiClient } from "@/lib/apiClient";
import { papersQuery } from "@/features/papers/data/papers";
import { retryUnlessRefused, runsQuery } from "../entry/useDataSets";

const summariesQuery = (topicId: string, runId: string) =>
  queryOptions({
    queryKey: ["run-results", topicId, runId],
    queryFn: () => apiClient.listResults({ topicId, runId }),
    retry: retryUnlessRefused,
  });

const resultQuery = (topicId: string, runId: string, resultId: string) =>
  queryOptions({
    queryKey: ["run-result", topicId, runId, resultId],
    queryFn: () => apiClient.unsigned.getResult({ topicId, runId, resultId }),
    retry: retryUnlessRefused,
  });

export type StudyData = {
  /** A paper's title, or its id until the papers are read. */
  name: (paperId: string) => string;
  run: Run | undefined;
  results: ReadonlyMap<string, Result>;
};

/** What the list reads beside the spec: the papers' titles, the run's frame,
 *  and the result of each paper the list names. */
export function useStudyData(topicId: string, runId: string | undefined, paperIds: readonly string[], schemaVersion: string | undefined): StudyData {
  const named = paperIds.length > 0;
  const papers = useQuery({ ...papersQuery(topicId), enabled: named });
  const runs = useQuery({ ...runsQuery(topicId), enabled: named && runId !== undefined });
  const summaries = useQuery({ ...summariesQuery(topicId, runId ?? ""), enabled: named && runId !== undefined });
  const wanted = (summaries.data ?? []).filter(
    (summary) => paperIds.includes(summary.paperId) && summary.schemaVersion === schemaVersion,
  );
  const loaded = useQueries({ queries: wanted.map((summary) => resultQuery(topicId, runId ?? "", summary.id)) });

  const titles = new Map((papers.data ?? []).map((paper) => [paper.id, paper.publication.title]));
  return {
    name: (paperId) => titles.get(paperId) ?? paperId,
    run: runs.data?.find((run) => run.id === runId),
    results: new Map(loaded.flatMap((query) => (query.data ? [[query.data.paperId, query.data] as const] : []))),
  };
}
