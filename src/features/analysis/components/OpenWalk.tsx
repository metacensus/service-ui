import { Navigate } from "@tanstack/react-router";
import { firstOpenPaper, paperCriteria } from "../model/review";
import { useReview, useWalk } from "./QuestionReview";

/** A question's root: it opens the walk at the member's first paper with a criterion open, else at the overall answer. */
export function OpenWalkPage() {
  const { topicId, questionId, choices } = useReview();
  const walk = useWalk(topicId, questionId);
  if (walk.gate !== null) return walk.gate;

  const paperId = firstOpenPaper(paperCriteria(walk.methodology), choices, walk.question.paperIds);
  const params = { topicId, questionId };
  return paperId === undefined ? (
    <Navigate to="/topics/$topicId/topic-analysis/questions/$questionId/answer" params={params} replace />
  ) : (
    <Navigate
      to="/topics/$topicId/topic-analysis/questions/$questionId/papers/$paperId"
      params={{ ...params, paperId }}
      replace
    />
  );
}
