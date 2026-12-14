import { ErrorState, LoadingState } from "@metacensus/library-ui";
import { Navigate } from "@tanstack/react-router";
import { useWalk } from "../data/review";
import { notServed } from "../hooks/useEvidenceQuestions";
import { firstOpenPaper, paperCriteria } from "../model/review";
import { ReviewNotAvailable, useReview } from "./QuestionReview";

/** A question's root: it opens the walk at the member's first paper with a criterion open, else at the overall answer. */
export function OpenWalkPage() {
  const { topicId, questionId, choices } = useReview();
  const { question, methodology } = useWalk(topicId, questionId);

  if (notServed(question.error) || notServed(methodology.error)) return <ReviewNotAvailable />;
  if (question.isError || methodology.isError)
    return <ErrorState>The question could not be loaded.</ErrorState>;
  if (question.isPending || methodology.isPending) return <LoadingState label="Loading the question" />;

  const paperId = firstOpenPaper(paperCriteria(methodology.data), choices, question.data.paperIds);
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
