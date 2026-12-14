"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { ReviewIndexNotFoundError, type ReviewIndex, type ReviewTasksDocument } from "../data/reviewIndex";
import { reviewTasksFromIndex } from "../model/reviewTasks";

// The API serves no review tasks yet: the index is empty and a paper's tasks are not found, so the pages show their empty state.
const emptyIndex = async (runId: string): Promise<ReviewIndex> => ({ run_id: runId, papers: [] });
const noTasks = async (runId: string, paperId: string): Promise<ReviewTasksDocument> => {
  throw new ReviewIndexNotFoundError(`review-tasks of ${paperId} in ${runId}`, 404, "Not Found");
};

const staticSeedFile = { staleTime: Infinity, retry: false } as const;

const reviewIndexQueryKey = (runId: string) =>
  ["reviewer-workspace", runId, "review-index"] as const;

const reviewTasksQueryKey = (runId: string, paperId: string) =>
  ["reviewer-workspace", runId, "review-tasks", paperId] as const;

export function useReviewIndex(runId: string | null) {
  const query = useQuery({
    queryKey: reviewIndexQueryKey(runId ?? "unresolved"),
    queryFn: () => emptyIndex(runId!),
    enabled: runId !== null,
    ...staticSeedFile,
  });
  const tasks = useMemo(
    () => (query.data ? reviewTasksFromIndex(query.data) : null),
    [query.data]
  );
  return { query, index: query.data ?? null, tasks };
}

export function useReviewTasksDocument(runId: string | null, paperId: string | null) {
  return useQuery({
    queryKey: reviewTasksQueryKey(runId ?? "unresolved", paperId ?? "none"),
    queryFn: () => noTasks(runId!, paperId!),
    enabled: runId !== null && paperId !== null,
    ...staticSeedFile,
  });
}
