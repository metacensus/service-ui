import { Card, EmptyState } from "@metacensus/library-ui";
import { categoryHues } from "../model/colour";
import { heldBy, type EvidenceQuestion } from "../model/evidenceQuestion";
import { CategoryMark, QuestionLink, referenceCount, StateChip } from "./shared";

type Props = { topicId: string; questions: readonly EvidenceQuestion[]; userId: string | undefined };

/** The signed-in member's questions, open ones first; listed, not dealt. */
const MyQueue = ({ topicId, questions, userId }: Props) => {
  const hues = categoryHues(questions);
  const { open, answered } = heldBy(questions, userId);
  const queue = [
    ...open.map((q) => ({ q, state: "held" as const })),
    ...answered.map((q) => ({ q, state: "answered" as const })),
  ];
  if (queue.length === 0) {
    return <EmptyState>No evidence questions are in your queue.</EmptyState>;
  }
  return (
    <ul className="mt-2 flex flex-col gap-2">
      {queue.map(({ q, state }) => (
        <li key={q.id}>
          <Card
            as="div"
            level={3}
            title={<QuestionLink topicId={topicId} question={q} userId={userId} />}
            status={<StateChip state={state} />}
            meta={referenceCount(q.paperIds.length)}
            tags={<CategoryMark category={q.category} hue={hues.get(q.category)!} />}
          />
        </li>
      ))}
    </ul>
  );
};

export default MyQueue;
