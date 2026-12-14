import { ErrorState, LoadingState, Notice, StatusLine } from "@metacensus/library-ui";
import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, useState, type ReactNode } from "react";
import { answersQuery, gradesQuery, notServed, saveError, useSave, type Save } from "../data/review";
import { useGetUserId } from "@/hooks/useGetUserId";
import { choicesOf, choose, gradeFor, type Choices, type Draft, type GradeDraft } from "../model/review";

type Review = {
  topicId: string;
  questionId: string;
  choices: Choices;
  /** Changes an answer in the walk; with `save`, saves it too. */
  setChoice: (paperId: string, criterionId: string, change: Partial<Draft>, save?: boolean) => void;
  grade: GradeDraft;
  /** Changes the grade in the walk; with `save`, saves it too. */
  setGrade: (grade: GradeDraft, save?: boolean) => void;
  submit: () => void;
  /** When the caller submitted their review; once set, nothing in it changes. */
  submitted?: string;
  saving: SaveState;
};

/** How the walk's last save went. */
export type SaveState = { state: "idle" | "busy" | "done" | "failed"; error: unknown };

const ReviewContext = createContext<Review | null>(null);

export const useReview = (): Review => {
  const review = useContext(ReviewContext);
  if (!review) throw new Error("useReview is called outside a QuestionReview");
  return review;
};

/** Says the review's routes are not served yet. */
export const ReviewNotAvailable = ({ onRetry }: { onRetry?: () => void }) => (
  <ErrorState onRetry={onRetry}>Reviews are not available yet.</ErrorState>
);

/** Holds the member's answers to one question across its papers and its
 *  overall step, from their own stored answers and grade. */
export function QuestionReview({
  topicId,
  questionId,
  children,
}: {
  topicId: string;
  questionId: string;
  children: ReactNode;
}) {
  const { userId } = useGetUserId();
  const enabled = userId !== undefined;
  const answers = useQuery({ ...answersQuery(topicId, questionId, userId ?? ""), enabled });
  const grades = useQuery({ ...gradesQuery(topicId, questionId, userId ?? ""), enabled });
  const retry = () => {
    void answers.refetch();
    void grades.refetch();
  };

  // Only the first load gates the walk: once Held is mounted, a failed
  // refetch must not unmount it and drop the answers it holds.
  if (answers.data === undefined || grades.data === undefined || userId === undefined) {
    if (notServed(answers.error) || notServed(grades.error)) return <ReviewNotAvailable onRetry={retry} />;
    if (!answers.isError && !grades.isError) return <LoadingState label="Loading your answers" lines={2} />;
    return <ErrorState onRetry={retry}>Your answers could not be loaded.</ErrorState>;
  }

  const grade = gradeFor(grades.data, userId);
  return (
    <Held
      topicId={topicId}
      questionId={questionId}
      userId={userId}
      initialChoices={choicesOf(answers.data, userId)}
      initialGrade={{ grade: grade?.grade ?? "", reason: grade?.reason ?? "" }}
      submitted={grade?.submitted}
    >
      {children}
    </Held>
  );
}

/** Seeds the walk's state once, from the answers read, and saves each change. */
export function Held({
  topicId,
  questionId,
  userId,
  initialChoices,
  initialGrade,
  submitted,
  children,
}: {
  topicId: string;
  questionId: string;
  userId: string;
  initialChoices: Choices;
  initialGrade: GradeDraft;
  submitted?: string;
  children: ReactNode;
}) {
  const [choices, setChoices] = useState(initialChoices);
  const [grade, setGrade] = useState(initialGrade);
  const save = useSave(topicId, questionId, userId);
  const send = (next: Save) => {
    if (!submitted) save.mutate(next);
  };
  const review: Review = {
    topicId,
    questionId,
    choices,
    setChoice: (paperId, criterionId, change, saving) => {
      if (submitted) return;
      const next = choose(choices, paperId, criterionId, change);
      setChoices(next);
      if (saving) send({ answer: { paperId, criterionId, ...next[paperId]![criterionId]! } });
    },
    grade,
    setGrade: (next, saving) => {
      if (submitted) return;
      setGrade(next);
      if (saving) send({ grade: { ...next, submit: false } });
    },
    submit: () => send({ grade: { ...grade, submit: true } }),
    submitted,
    // Once submitted, the notice says so in place of the last save.
    saving: {
      state: submitted ? "idle" : save.isPending ? "busy" : save.isError ? "failed" : save.isSuccess ? "done" : "idle",
      error: save.error,
    },
  };
  return <ReviewContext.Provider value={review}>{children}</ReviewContext.Provider>;
}

/** How the walk's last save went; `missing` names what a submission lacks. */
export function Saving({ saving, missing }: { saving?: SaveState; missing?: readonly string[] }) {
  if (!saving || saving.state === "idle") return null;
  return (
    <StatusLine state={saving.state}>
      {saving.state === "busy" ? "Saving…" : saving.state === "done" ? "Saved." : saveError(saving.error, missing)}
    </StatusLine>
  );
}

/** Says the review is submitted and no longer changes. */
export function Submitted({ submitted }: { submitted?: string }) {
  if (!submitted) return null;
  return (
    <Notice tone="success" title="Submitted">
      You submitted your review of this question on {new Date(submitted).toLocaleDateString()}. It no longer
      changes.
    </Notice>
  );
}
