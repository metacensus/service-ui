import {
  ChoiceCards,
  EmptyState,
  Field,
  Label,
  LoadingState,
  RadioGroup,
  StickyBar,
  Textarea,
} from "@metacensus/library-ui";
import { useQueries, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useMemo } from "react";
import {
  criteriaQuery,
  gradesQuery,
  paperHeadingQuery,
  reviewQuestionQuery,
  type PaperHeading,
} from "../data/review";
import {
  choiceOf,
  criteriaInOrder,
  paperDone,
  type Choices,
  type Criterion,
  type EvidenceGrade,
  type ReviewQuestion,
} from "../model/review";
import { useReview, type OverallDraft } from "./QuestionReview";

type OverallStepProps = {
  topicId: string;
  question: ReviewQuestion;
  criteria: Criterion[];
  grades: EvidenceGrade[];
  headings: Record<string, PaperHeading | undefined>;
  choices: Choices;
  onChoose: (paperId: string, criterionId: string, value: string) => void;
  overall: OverallDraft;
  onOverall: (overall: OverallDraft) => void;
};

/** A question answered from all its papers: an evidence level and its reason,
 *  beside the member's own answers on each paper, each open to revision. */
export function OverallStep({
  topicId,
  question,
  criteria,
  grades,
  headings,
  choices,
  onChoose,
  overall,
  onOverall,
}: OverallStepProps) {
  const open = question.paperIds.filter((paperId) => !paperDone(criteria, choices, paperId));
  const missing = [
    open.length > 0 && `answers on ${open.length} ${open.length === 1 ? "paper" : "papers"}`,
    !overall.gradeId && "an evidence level",
    !overall.reason.trim() && "its reason",
  ].filter(Boolean);
  const titleOf = (paperId: string) => headings[paperId]?.title ?? paperId;

  return (
    <article className="my-6 flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">The overall answer</p>
        <h2 className="text-lg font-bold">{question.text}</h2>
      </header>
      <section aria-labelledby="overall-level" className="flex max-w-2xl flex-col gap-4">
        <h3 id="overall-level" className="font-bold">
          From all its papers
        </h3>
        {grades.length === 0 ? (
          <EmptyState>The methodology&rsquo;s evidence levels are not set yet.</EmptyState>
        ) : (
          <ChoiceCards
            label="Evidence level"
            name="evidence-level"
            options={grades.map(({ gradeId, label, description }) => ({
              value: gradeId,
              label,
              description,
            }))}
            value={overall.gradeId}
            onChange={(gradeId) => onOverall({ ...overall, gradeId })}
          />
        )}
        <Field>
          <Label htmlFor="overall-reason">Its reason</Label>
          <Textarea
            id="overall-reason"
            required
            value={overall.reason}
            onChange={(event) => onOverall({ ...overall, reason: event.target.value })}
          />
        </Field>
      </section>
      <section aria-labelledby="overall-papers" className="flex flex-col gap-6">
        <h3 id="overall-papers" className="font-bold">
          Your answers, paper by paper
        </h3>
        {question.paperIds.map((paperId) => (
          <section key={paperId} aria-label={titleOf(paperId)} className="flex flex-col gap-3">
            <h4 className="font-semibold">
              <Link
                to="/topics/$topicId/topic-analysis/questions/$questionId/papers/$paperId"
                params={{ topicId, questionId: question.questionId, paperId }}
              >
                {titleOf(paperId)}
              </Link>
            </h4>
            {criteria.map((criterion) => (
              <RadioGroup
                key={criterion.criterionId}
                label={criterion.text}
                name={`${paperId}:${criterion.criterionId}`}
                options={criterion.options}
                value={choiceOf(choices, paperId, criterion.criterionId) ?? null}
                onChange={(value) => onChoose(paperId, criterion.criterionId, value)}
              />
            ))}
          </section>
        ))}
      </section>
      <StickyBar side="bottom">
        <p>
          {missing.length === 0
            ? "Every answer is given."
            : `Required, with no answer: ${missing.join(", ")}.`}
        </p>
      </StickyBar>
    </article>
  );
}

/** The route's page: the overall answer, read through the review's queries. */
export function OverallStepPage() {
  const { topicId, questionId, choices, setChoice, overall, setOverall } = useReview();
  const question = useQuery(reviewQuestionQuery(topicId, questionId));
  const criteria = useQuery(criteriaQuery(topicId, questionId));
  const grades = useQuery(gradesQuery(topicId));
  const paperIds = question.data?.paperIds ?? [];
  const headings = useQueries({
    queries: paperIds.map((paperId) => paperHeadingQuery(topicId, paperId)),
    combine: (results) =>
      Object.fromEntries(results.map((result, i) => [paperIds[i], result.data])),
  });
  const ordered = useMemo(() => (criteria.data ? criteriaInOrder(criteria.data) : null), [criteria.data]);

  if (question.isPending || criteria.isPending || grades.isPending)
    return <LoadingState label="Loading the question" />;
  if (!question.data || !ordered)
    return <EmptyState>This question&rsquo;s criteria are not set yet.</EmptyState>;

  return (
    <OverallStep
      topicId={topicId}
      question={question.data}
      criteria={ordered}
      grades={grades.data ?? []}
      headings={headings}
      choices={choices}
      onChoose={setChoice}
      overall={overall}
      onOverall={setOverall}
    />
  );
}
