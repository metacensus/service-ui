"use client";

import { useMemo } from "react";
import type { ReviewIndex } from "../data/reviewIndex";
import { resolveReviewScope } from "../model/reviewTasks";
import { useApprovedRun } from "./useApprovedRun";
import { useReviewSessionFlag } from "./useSessionValue";

/**
 * The papers Review covers. "Approved papers only" is the member's own view,
 * kept for the session, on by default once the run has an approved version and
 * absent before one. It changes nothing for any other member.
 */
export function useReviewScope(topicId: string, runId: string | null, index: ReviewIndex | null) {
  const approved = useApprovedRun(topicId, runId);
  const [chosen, setChosen] = useReviewSessionFlag("approvedOnly", runId ?? undefined);

  const versioned = approved.status === "ready" && approved.hasVersion;
  const readFailed = approved.status === "error" && !approved.unserved;
  // A version that is not read never turns into all papers while the view asks for approved ones.
  const loading = chosen && approved.status === "loading" && !approved.unserved;
  const failed = chosen && readFailed;
  const approvedOnly = chosen && versioned;

  const scope = useMemo(
    () => (index && !loading && !failed ? resolveReviewScope(index, approvedOnly, approvedOnly ? approved.removed : null) : null),
    [index, loading, failed, approvedOnly, approved.removed]
  );

  return {
    scope,
    loading,
    failed,
    /** The toggle's state; null where it is not offered. */
    approvedOnly: versioned || readFailed ? chosen : null,
    setApprovedOnly: setChosen,
    retry: approved.retry,
  };
}
