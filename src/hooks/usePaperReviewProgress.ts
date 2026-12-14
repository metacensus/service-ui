"use client";

import { useCallback, useMemo } from "react";
import { resolveRunId } from "@/features/reviewer-workspace/data/runResolver";
import { useReviewIndex } from "@/features/reviewer-workspace/hooks/useReviewIndex";
import { useReviewState } from "@/features/reviewer-workspace/hooks/useReviewState";
import type { ReviewSeed } from "@/features/reviewer-workspace/model/rowStatus";
import type { StoredReviewAction } from "@/features/reviewer-workspace/types";
import {
  computePaperReviewProgress,
  progressForPaper,
  reviewPaperIdsByPmid,
  type PaperReviewProgress,
} from "@/functions/paperReviewProgress";
import type { Publication } from "@metacensus/library-api";

type Read = Pick<Publication, "identifiers">;

export type PapersReview = {
  /** "unavailable": no run, or the index or the Review store failed; place by stored status. */
  status: "loading" | "ready" | "unavailable";
  progressFor: (publication: Read) => PaperReviewProgress | null;
  isAdjudicated: (publication: Read) => boolean;
  actions: StoredReviewAction[];
  seed: ReviewSeed | null;
};

/** A missing run or a failed read is unavailable; otherwise loading until the index, actions and seed all settle. */
export function papersReviewStatus(gate: {
  hasRun: boolean;
  failed: boolean;
  pending: boolean;
}): PapersReview["status"] {
  if (!gate.hasRun || gate.failed) return "unavailable";
  return gate.pending ? "loading" : "ready";
}

/** Review task progress per stored paper, from the shared index cache and Review store. */
export function usePaperReviewProgress(topicId: string): PapersReview {
  const runId = resolveRunId(topicId);
  const { query: indexQuery, index, tasks } = useReviewIndex(topicId, runId);
  const { actions, actionsQuery, reviewSeed, reviewSeedPending } = useReviewState(topicId, runId);

  const status = papersReviewStatus({
    hasRun: runId !== null,
    failed: indexQuery.isError || actionsQuery.isError,
    pending: indexQuery.isPending || actionsQuery.isPending || reviewSeedPending,
  });

  const byPmid = useMemo(
    () => reviewPaperIdsByPmid(index ? index.papers.map((paper) => paper.paper_id) : []),
    [index]
  );
  const progress = useMemo(
    () =>
      status === "ready" && tasks
        ? computePaperReviewProgress(tasks, actions, reviewSeed)
        : new Map<string, PaperReviewProgress>(),
    [status, tasks, actions, reviewSeed]
  );
  const progressFor = useCallback(
    (publication: Read) => progressForPaper(publication, byPmid, progress),
    [byPmid, progress]
  );
  const isAdjudicated = useCallback(
    (publication: Read) => progressFor(publication)?.adjudicated ?? false,
    [progressFor]
  );
  return { status, progressFor, isAdjudicated, actions, seed: reviewSeed };
}
