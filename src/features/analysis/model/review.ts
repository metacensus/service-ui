import type { PdfAnchor } from "@metacensus/library-ui/pdf";
import type { EvidenceQuestion } from "./evidenceQuestion";
import type { ExtractionValue, ProtocolElement } from "@/features/extraction";

// The evidence review's records, as
// https://github.com/metacensus/service-ui-app/issues/111#issuecomment-7686443215 shapes them.

/** The part of a topic's evidence question the review walks: its text and the
 *  papers it rests on, in order. */
export type ReviewQuestion = Pick<EvidenceQuestion, "id" | "text" | "paperIds">;

/** The protocol's elements a question reads, and one paper's values for
 *  them with the passages each was read from. */
export type QuestionData = {
  elements: ProtocolElement[];
  values: ExtractionValue[];
};

export type CriterionOption = {
  value: string;
  label: string;
  description?: string;
};

/** One thing asked of each paper; its answer is required. */
export type Criterion = {
  criterionId: string;
  text: string;
  options: CriterionOption[];
};

/** A question's criteria: its priors, the methodology's study-quality
 *  criteria, then its own sub-question. */
export type QuestionCriteria = {
  questionId: string;
  priors: Criterion[];
  subQuestion: Criterion;
};

/** A member's answer to one criterion on one paper, and the passages it
 *  rests on. */
export type CriterionAnswer = {
  questionId: string;
  paperId: string;
  criterionId: string;
  userId: string;
  value: string;
  evidence: PdfAnchor[];
};

export type EvidenceGrade = {
  gradeId: string;
  label: string;
  description: string;
};

/** A member's answer to a question from all its papers. */
export type OverallAnswer = {
  questionId: string;
  userId: string;
  gradeId: string;
  reason: string;
};

/** The criteria in the order a paper is worked: priors first, the question's
 *  own last. */
export const criteriaInOrder = (criteria: QuestionCriteria): Criterion[] => [
  ...criteria.priors,
  criteria.subQuestion,
];

/** The member's choices while walking: per paper, per criterion, the chosen
 *  option's value. */
export type Choices = Record<string, Record<string, string>>;

/** Assumes `answers` are the caller's own, as the answers route returns them,
 *  so no other member's answer reaches the walk. */
export const choicesOf = (answers: readonly CriterionAnswer[]): Choices => {
  const choices: Choices = {};
  for (const { paperId, criterionId, value } of answers)
    (choices[paperId] ??= {})[criterionId] = value;
  return choices;
};

export const choose = (
  choices: Choices,
  paperId: string,
  criterionId: string,
  value: string,
): Choices => ({ ...choices, [paperId]: { ...choices[paperId], [criterionId]: value } });

export const choiceOf = (choices: Choices, paperId: string, criterionId: string) =>
  choices[paperId]?.[criterionId];

/** Where a paper's walk opens: its first unanswered criterion, else its last. */
export const firstOpen = (criteria: readonly Criterion[], choices: Choices, paperId: string) => {
  const open = criteria.findIndex((c) => !choiceOf(choices, paperId, c.criterionId));
  return open === -1 ? Math.max(criteria.length - 1, 0) : open;
};

export const paperDone = (criteria: readonly Criterion[], choices: Choices, paperId: string) =>
  criteria.every((c) => !!choiceOf(choices, paperId, c.criterionId));

/** The first of a question's papers with a criterion still open; none once every paper is done. */
export const firstOpenPaper = (criteria: readonly Criterion[], choices: Choices, paperIds: readonly string[]) =>
  paperIds.find((paperId) => !paperDone(criteria, choices, paperId));

/** Where Next leads from criterion `index` of `paperId`: the paper's next
 *  criterion, else its first still open, else the question's next paper,
 *  else the overall answer; none while the criterion is unanswered. */
export type Step =
  | { to: "criterion"; index: number }
  | { to: "paper"; paperId: string }
  | { to: "overall" };

export const next = (
  criteria: readonly Criterion[],
  choices: Choices,
  paperIds: readonly string[],
  paperId: string,
  index: number,
): Step | undefined => {
  const criterion = criteria[index];
  if (!criterion || !choiceOf(choices, paperId, criterion.criterionId)) return undefined;
  if (index < criteria.length - 1) return { to: "criterion", index: index + 1 };
  if (!paperDone(criteria, choices, paperId))
    return { to: "criterion", index: firstOpen(criteria, choices, paperId) };
  const after = paperIds[paperIds.indexOf(paperId) + 1];
  return after ? { to: "paper", paperId: after } : { to: "overall" };
};
