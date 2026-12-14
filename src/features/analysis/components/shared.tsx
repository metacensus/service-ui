import type { Question } from "@metacensus/library-api";
import { Button, CheckIcon, PlusIcon, ProgressIcon, StatusChip } from "@metacensus/library-ui";
import { Link } from "@tanstack/react-router";
import { HOLD_WORDS, useSetHold } from "../hooks/useEvidenceQuestions";
import { refusal } from "../model/refusal";
import { holdOf, holdsOf, stateLabel, stateOf, type QuestionState } from "../model/evidenceQuestion";

export type Person = { id: string; name: string };

export const QuestionLink = ({ topicId, question }: { topicId: string; question: Question }) => (
  <Link to="/topics/$topicId/topic-analysis/questions/$questionId" params={{ topicId, questionId: question.id }}>
    {question.text}
  </Link>
);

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

/** A member by name, or by id while the name is not at hand. */
export const personName = (people: readonly Person[], userId: string): string =>
  people.find((p) => p.id === userId)?.name ?? userId;

export const holderNames = (q: Question, people: readonly Person[]): string =>
  holdsOf(q).map((h) => personName(people, h.userId)).join(", ");

/** A member who has submitted cannot leave, so it offers nothing then. */
export const HoldButton = ({ topicId, question, userId }: { topicId: string; question: Question; userId: string | undefined }) => {
  const setHold = useSetHold(topicId);
  const hold = holdOf(question, userId);
  if (!userId || hold?.submitted) return null;
  const held = !hold;
  const label = hold ? "Leave" : stateOf(question) === "unclaimed" ? "Claim" : "Join";
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        variant="secondary"
        aria-label={`${label}: ${question.text}`}
        disabled={setHold.isPending}
        onClick={() => setHold.mutate({ questionIds: [question.id], held })}
      >
        {label}
      </Button>
      {setHold.isError && <span role="alert">{refusal(setHold.error, HOLD_WORDS)}</span>}
    </span>
  );
};

export const ClaimSection = ({
  topicId,
  category,
  questions,
  userId,
}: {
  topicId: string;
  category: string;
  questions: readonly Question[];
  userId: string | undefined;
}) => {
  const setHold = useSetHold(topicId);
  const open = questions.filter((q) => !holdOf(q, userId));
  if (!userId || open.length === 0) return null;
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        variant="secondary"
        aria-label={`Claim all ${category} questions`}
        disabled={setHold.isPending}
        onClick={() => setHold.mutate({ questionIds: open.map((q) => q.id), held: true })}
      >
        Claim all
      </Button>
      {setHold.isError && <span role="alert">{refusal(setHold.error, HOLD_WORDS)}</span>}
    </span>
  );
};
