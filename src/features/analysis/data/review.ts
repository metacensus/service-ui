import type { Author } from "@metacensus/library-api";
import type { PdfSource } from "@metacensus/library-ui/pdf";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/apiClient";
import type {
  CriterionAnswer,
  EvidenceGrade,
  OverallAnswer,
  QuestionCriteria,
  QuestionData,
  ReviewQuestion,
} from "../model/review";

// One query per record. The API serves no evidence question, criteria,
// answers, grades or paper file yet, so each of those reads is the absence it
// would return: a route replaces its queryFn and nothing else.

const key = (topicId: string, ...rest: string[]) => ["evidence-review", topicId, ...rest];

export const reviewQuestionQuery = (topicId: string, questionId: string) =>
  queryOptions({
    queryKey: key(topicId, "question", questionId),
    queryFn: async (): Promise<ReviewQuestion | null> => null,
  });

export const criteriaQuery = (topicId: string, questionId: string) =>
  queryOptions({
    queryKey: key(topicId, "criteria", questionId),
    queryFn: async (): Promise<QuestionCriteria | null> => null,
  });

/** The caller's own answers to a question's criteria, on every paper. */
export const answersQuery = (topicId: string, questionId: string) =>
  queryOptions({
    queryKey: key(topicId, "answers", questionId),
    queryFn: async (): Promise<CriterionAnswer[]> => [],
  });

/** The caller's own overall answer to a question. */
export const overallAnswerQuery = (topicId: string, questionId: string) =>
  queryOptions({
    queryKey: key(topicId, "overall", questionId),
    queryFn: async (): Promise<OverallAnswer | null> => null,
  });

/** The methodology's evidence levels. */
export const gradesQuery = (topicId: string) =>
  queryOptions({
    queryKey: key(topicId, "grades"),
    queryFn: async (): Promise<EvidenceGrade[]> => [],
  });

export const questionDataQuery = (topicId: string, questionId: string, paperId: string) =>
  queryOptions({
    queryKey: key(topicId, "data", questionId, paperId),
    queryFn: async (): Promise<QuestionData | null> => null,
  });

/** The paper's uploaded PDF file. */
export const pdfSourceQuery = (topicId: string, paperId: string) =>
  queryOptions({
    queryKey: key(topicId, "pdf", paperId),
    queryFn: async (): Promise<PdfSource | null> => null,
  });

const name = ({ literal, given, family }: Author) =>
  literal || [given, family].filter(Boolean).join(" ");

/** What the walk names a paper by: its title, authors and year. */
export type PaperHeading = { title: string; authors: string; year: string };

export const paperHeadingQuery = (topicId: string, paperId: string) =>
  queryOptions({
    queryKey: ["paper", topicId, paperId, "heading"],
    queryFn: async (): Promise<PaperHeading> => {
      const paper = await apiClient.getPaper({ topicId, paperId });
      const { title, authors, published } = await apiClient.unsigned.getPublication({
        publicationId: paper.publicationId,
      });
      return {
        title,
        authors: authors.map(name).filter(Boolean).join(", "),
        year: published.slice(0, 4),
      };
    },
  });

export const usePaperHeading = (topicId: string, paperId: string) =>
  useQuery(paperHeadingQuery(topicId, paperId));
