import { ErrorState, LoadingState } from "@metacensus/library-ui";
import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, useState, type ReactNode } from "react";
import { answersQuery, overallAnswerQuery } from "../data/review";
import { choicesOf, choose, type Choices } from "../model/review";

/** The overall answer as it is being given. */
export type OverallDraft = { gradeId: string | null; reason: string };

type Review = {
  topicId: string;
  questionId: string;
  choices: Choices;
  setChoice: (paperId: string, criterionId: string, value: string) => void;
  overall: OverallDraft;
  setOverall: (overall: OverallDraft) => void;
};

const ReviewContext = createContext<Review | null>(null);

export const useReview = (): Review => {
  const review = useContext(ReviewContext);
  if (!review) throw new Error("useReview is called outside a QuestionReview");
  return review;
};

/** Holds the member's answers to one question across its papers and its
 *  overall step, from their own stored answers. No route stores an answer
 *  yet, so what the member gives lives here while they walk. */
export function QuestionReview({
  topicId,
  questionId,
  children,
}: {
  topicId: string;
  questionId: string;
  children: ReactNode;
}) {
  const answers = useQuery(answersQuery(topicId, questionId));
  const overall = useQuery(overallAnswerQuery(topicId, questionId));

  // Only the first load gates the walk: once Held is mounted, a failed
  // refetch must not unmount it and drop the answers it holds.
  if (answers.data === undefined || overall.data === undefined) {
    if (!answers.isError && !overall.isError)
      return <LoadingState label="Loading your answers" lines={2} />;
    return (
      <ErrorState
        onRetry={() => {
          void answers.refetch();
          void overall.refetch();
        }}
      >
        Your answers could not be loaded.
      </ErrorState>
    );
  }

  return (
    <Held
      topicId={topicId}
      questionId={questionId}
      initialChoices={choicesOf(answers.data)}
      initialOverall={{ gradeId: overall.data?.gradeId ?? null, reason: overall.data?.reason ?? "" }}
    >
      {children}
    </Held>
  );
}

/** Seeds the walk's state once, from the answers read. */
export function Held({
  topicId,
  questionId,
  initialChoices,
  initialOverall,
  children,
}: {
  topicId: string;
  questionId: string;
  initialChoices: Choices;
  initialOverall: OverallDraft;
  children: ReactNode;
}) {
  const [choices, setChoices] = useState(initialChoices);
  const [overall, setOverall] = useState(initialOverall);
  const review: Review = {
    topicId,
    questionId,
    choices,
    setChoice: (paperId, criterionId, value) =>
      setChoices((current) => choose(current, paperId, criterionId, value)),
    overall,
    setOverall,
  };
  return <ReviewContext.Provider value={review}>{children}</ReviewContext.Provider>;
}
