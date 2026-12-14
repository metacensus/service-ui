import type { Author } from "@metacensus/library-api";
import type { PdfSource } from "@metacensus/library-ui/pdf";
import { queryOptions } from "@tanstack/react-query";
import { apiClient } from "@/lib/apiClient";
import { evidenceQuestionsQuery } from "../hooks/useEvidenceQuestions";
import type {
  CriterionAnswer,
  EvidenceGrade,
  OverallAnswer,
  QuestionCriteria,
  QuestionData,
  ReviewQuestion,
} from "../model/review";
import { criteriaInOrder } from "../model/review";

// One query per record. The API serves no evidence question, criteria,
// answers, grades or paper file yet, and stores no answer, so each of those
// reads is the absence it would return, and the walk holds what the member
// gives: a route replaces its queryFn and nothing else.

const key = (topicId: string, ...rest: string[]) => ["evidence-review", topicId, ...rest];

export const reviewQuestionQuery = (topicId: string, questionId: string) =>
  queryOptions({
    ...evidenceQuestionsQuery(topicId),
    select: (questions): ReviewQuestion | null => questions.find((q) => q.id === questionId) ?? null,
  });

export const criteriaQuery = (topicId: string, questionId: string) =>
  queryOptions({
    queryKey: key(topicId, "criteria", questionId),
    queryFn: async (): Promise<QuestionCriteria | null> => null, // library-api#275
    select: (criteria) => criteria && criteriaInOrder(criteria),
  });

/** The caller's own answers to a question's criteria, on every paper. */
export const answersQuery = (topicId: string, questionId: string) =>
  queryOptions({
    queryKey: key(topicId, "answers", questionId),
    queryFn: async (): Promise<CriterionAnswer[]> => [], // library-api#276
  });

/** The caller's own overall answer to a question. */
export const overallAnswerQuery = (topicId: string, questionId: string) =>
  queryOptions({
    queryKey: key(topicId, "overall", questionId),
    queryFn: async (): Promise<OverallAnswer | null> => null, // library-api#277
  });

export const gradesQuery = (topicId: string) =>
  queryOptions({
    queryKey: key(topicId, "grades"),
    queryFn: async (): Promise<EvidenceGrade[]> => [], // library-api#268
  });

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
