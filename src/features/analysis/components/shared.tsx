import { CheckIcon, PlusIcon, ProgressIcon, StatusChip } from "@metacensus/library-ui";
import { Link } from "@tanstack/react-router";
import { stateLabel, walkStart, type EvidenceQuestion, type QuestionState } from "../model/evidenceQuestion";

export type Person = { id: string; name: string };

/** The question's text, linked to its walk. */
export const QuestionLink = ({
  topicId,
  question,
  userId,
}: {
  topicId: string;
  question: EvidenceQuestion;
  userId: string | undefined;
}) => {
  const start = walkStart(question, userId);
  const params = { topicId, questionId: question.id };
  return start.to === "paper" ? (
    <Link
      to="/topics/$topicId/topic-analysis/questions/$questionId/papers/$paperId"
      params={{ ...params, paperId: start.paperId }}
    >
      {question.text}
    </Link>
  ) : (
    <Link to="/topics/$topicId/topic-analysis/questions/$questionId/answer" params={params}>
      {question.text}
    </Link>
  );
};

export const referenceCount = (n: number) => `${n} ${n === 1 ? "reference" : "references"}`;

const stateGlyph = { unclaimed: PlusIcon, held: ProgressIcon, answered: CheckIcon } as const;

export const StateChip = ({ state }: { state: QuestionState }) => {
  const Glyph = stateGlyph[state];
  return (
    <span className="inline-flex items-center gap-1">
      <Glyph aria-hidden />
      <StatusChip tone="neutral">{stateLabel[state]}</StatusChip>
    </span>
  );
};

export const CategoryMark = ({ category, hue }: { category: string; hue: string }) => (
  <span className="inline-flex items-center gap-1.5">
    <span aria-hidden className="inline-block size-2.5 rounded-sm" style={{ background: hue }} />
    {category}
  </span>
);

export const holderNames = (q: EvidenceQuestion, people: readonly Person[]): string =>
  q.holders.map((h) => people.find((p) => p.id === h.userId)?.name ?? h.userId).join(", ");
