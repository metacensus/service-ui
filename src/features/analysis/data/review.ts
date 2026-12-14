import {
  ApiError,
  type Answer,
  type AnswerSetRequest,
  type Author,
  type Failure,
  type Grade,
  type GradeSetRequest,
} from "@metacensus/library-api";
import type { PdfSource } from "@metacensus/library-ui/pdf";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/apiClient";
import { evidenceQuestionsQuery } from "../hooks/useEvidenceQuestions";
import type { QuestionData, ReviewQuestion } from "../model/review";

// One query per record. The API serves no paper file or question data yet, so
// those reads are the absence they would return: a route replaces its queryFn
// and nothing else.

const key = (topicId: string, ...rest: string[]) => ["evidence-review", topicId, ...rest];

const status = (error: unknown) => (error instanceof ApiError ? error.status : undefined);

/** A refusal's `Failure.code`, which tells refusals of one status apart. */
const code = (error: unknown) => {
  if (!(error instanceof ApiError)) return undefined;
  try {
    return (JSON.parse(error.body) as Partial<Failure>).code;
  } catch {
    return undefined;
  }
};

export const reviewQuestionQuery = (topicId: string, questionId: string) =>
  queryOptions({
    ...evidenceQuestionsQuery(topicId),
    select: (questions): ReviewQuestion | null => questions.find((q) => q.id === questionId) ?? null,
  });

/** The question a walk reviews. */
export const walkQuestionQuery = (topicId: string, questionId: string) =>
  queryOptions({
    queryKey: key(topicId, "question", questionId),
    queryFn: () => apiClient.unsigned.getQuestion({ topicId, questionId }),
  });

/** A methodology version; a version is never edited. */
export const methodologyQuery = (methodologyId: string) =>
  queryOptions({
    queryKey: ["methodology", methodologyId],
    queryFn: () => apiClient.unsigned.getMethodology({ methodologyId }),
    staleTime: Infinity,
  });

/** A walk's question and the methodology its criteria come from. */
export function useWalk(topicId: string, questionId: string) {
  const question = useQuery(walkQuestionQuery(topicId, questionId));
  const methodologyId = question.data?.methodologyId;
  const methodology = useQuery({
    ...methodologyQuery(methodologyId ?? ""),
    enabled: methodologyId !== undefined,
  });
  return { question, methodology };
}

/** The caller's answers to a question's criteria, on every paper and across them. */
export const answersQuery = (topicId: string, questionId: string, userId: string) =>
  queryOptions({
    queryKey: key(topicId, "answers", questionId, userId),
    queryFn: (): Promise<Answer[]> => apiClient.unsigned.listAnswers({ topicId, questionId, userId }),
  });

/** The caller's grades of a question: none, or their one. */
export const gradesQuery = (topicId: string, questionId: string, userId: string) =>
  queryOptions({
    queryKey: key(topicId, "grades", questionId, userId),
    queryFn: (): Promise<Grade[]> => apiClient.unsigned.listGrades({ topicId, questionId, userId }),
  });

/** One save of the walk: an answer, or the grade, which with `submit` submits the review. */
export type Save =
  | { answer: Omit<AnswerSetRequest, "topicId" | "questionId"> }
  | { grade: Omit<GradeSetRequest, "topicId" | "questionId"> };

/** The key every save of a question's walk shares. */
export const saveKey = (topicId: string, questionId: string) => key(topicId, "save", questionId);

/** Saves the caller's answers and grade one at a time, in order, so a submit
 *  never overtakes a save. A saved record replaces its cached one; a refusal
 *  rereads what the server holds. `onSettled` hears of every save. */
export function useSave(
  topicId: string,
  questionId: string,
  userId: string,
  onSettled: (save: Save, error: unknown) => void,
) {
  const client = useQueryClient();
  const answers = answersQuery(topicId, questionId, userId).queryKey;
  const grades = gradesQuery(topicId, questionId, userId).queryKey;
  return useMutation({
    mutationKey: saveKey(topicId, questionId),
    scope: { id: saveKey(topicId, questionId).join("/") },
    mutationFn: (save: Save): Promise<Answer | Grade> =>
      "answer" in save
        ? apiClient.unsigned.setAnswer({ topicId, questionId, ...save.answer })
        : apiClient.unsigned.setGrade({ topicId, questionId, ...save.grade }),
    onSuccess: (saved, save) => {
      if ("answer" in save) {
        const answer = saved as Answer;
        client.setQueryData(answers, (cached = []) => [
          ...cached.filter((a) => a.paperId !== answer.paperId || a.criterionId !== answer.criterionId),
          answer,
        ]);
      } else client.setQueryData(grades, [saved as Grade]);
    },
    onError: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: answers }),
        client.invalidateQueries({ queryKey: grades }),
      ]),
    onSettled: (_, error, save) => onSettled(save, error),
  });
}

export const questionDataQuery = (topicId: string, questionId: string, paperId: string) =>
  queryOptions({
    queryKey: key(topicId, "data", questionId, paperId),
    queryFn: async (): Promise<QuestionData | null> => null, // library-api#198
  });

export const pdfSourceQuery = (topicId: string, paperId: string) =>
  queryOptions({
    queryKey: key(topicId, "pdf", paperId),
    queryFn: async (): Promise<PdfSource | null> => null, // library-api#197
  });

const name = ({ literal, given, family }: Author) =>
  literal || [given, family].filter(Boolean).join(" ");

/** What the walk names a paper by: its title, authors and year. */
export type PaperHeading = { title: string; authors: string; year: string };

export const paperHeadingQuery = (topicId: string, paperId: string) =>
  queryOptions({
    queryKey: ["paper", topicId, paperId, "heading"],
    queryFn: async (): Promise<PaperHeading> => {
      const { publication } = await apiClient.getPaper({ topicId, paperId });
      if (!publication) throw new Error("The paper has no publication.");
      const { title, authors, published } = publication;
      return {
        title,
        authors: authors.map(name).filter(Boolean).join(", "),
        year: published.slice(0, 4),
      };
    },
  });

// protocol's `unavailable()` could take 501 too, and this would be it.
/** Every review route answers 501 until its store lands. */
export const notServed = (error: unknown) => status(error) === 501;

/** Why a save failed, in words; `missing` names what a submission lacks. */
export function saveError(error: unknown, missing: readonly string[] = []): string {
  switch (code(error)) {
    case "not_holder":
      return "Hold this question to answer it.";
    case "not_member":
      return "Only the topic's members answer its questions.";
    case "submitted":
      return "You have submitted your review of this question, so it no longer changes.";
    case "incomplete":
      return missing.length > 0
        ? `It can't be submitted yet. Still to give: ${missing.join(", ")}.`
        : "It can't be submitted yet: it lacks the grade, a required answer or a required reason.";
    case "reason_omitted":
      return "This answer takes no reason. Clear it and save again.";
    case "invalid_content":
      return "The question's methodology doesn't hold that answer. Reload and try again.";
  }
  switch (status(error)) {
    case 501:
      return "Saving reviews is not available yet.";
    case 404:
      return "This question no longer exists.";
  }
  return "We couldn't save your answer. Try again.";
}
