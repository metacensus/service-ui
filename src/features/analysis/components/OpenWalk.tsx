import { EmptyState, ErrorState, LoadingState } from "@metacensus/library-ui";
import { Navigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { criteriaQuery, reviewQuestionQuery } from "../data/review";
import { firstOpenPaper } from "../model/review";
import { useReview } from "./QuestionReview";

/** A question's root: it opens the walk at the member's first paper with a criterion open, else at the overall answer. */
export function OpenWalkPage() {
  const { topicId, questionId, choices } = useReview();
  const question = useQuery(reviewQuestionQuery(topicId, questionId));
  const criteria = useQuery(criteriaQuery(topicId, questionId));

  if (question.isError || criteria.isError)
    return <ErrorState>The question could not be loaded.</ErrorState>;
  if (question.isPending || criteria.isPending) return <LoadingState label="Loading the question" />;
  if (!question.data) return <EmptyState>The question could not be found.</EmptyState>;
  if (!criteria.data)
    return <EmptyState>This question&rsquo;s criteria are not set yet.</EmptyState>;

  const paperId = firstOpenPaper(criteria.data, choices, question.data.paperIds);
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
