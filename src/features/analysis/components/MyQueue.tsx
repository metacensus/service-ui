import { Card, EmptyState } from "@metacensus/library-ui";
import { categoriesOf, stateFor, type EvidenceQuestion } from "../model/evidenceQuestion";
import { categoryHues } from "../model/colour";
import { CategoryMark, referenceCount, StateChip } from "./shared";

type Props = { questions: readonly EvidenceQuestion[]; userId: string | undefined };

/** The signed-in member's questions, open ones first; listed, not dealt. */
const MyQueue = ({ questions, userId }: Props) => {
  const hues = categoryHues(categoriesOf(questions));
  const mine = questions.filter((q) => stateFor(q, userId));
  const ordered = [
    ...mine.filter((q) => stateFor(q, userId) === "held"),
    ...mine.filter((q) => stateFor(q, userId) === "answered"),
  ];
  if (ordered.length === 0) {
    return <EmptyState>No evidence questions are in your queue.</EmptyState>;
  }
  return (
    <ul className="mt-2 flex flex-col gap-2">
      {ordered.map((q) => (
        <li key={q.id}>
          <Card
            as="div"
            level={3}
            title={q.text}
            status={<StateChip state={stateFor(q, userId)!} />}
            meta={`${referenceCount(q.paperIds.length)}`}
            tags={<CategoryMark category={q.category} hue={hues.get(q.category)!} />}
          />
        </li>
      ))}
    </ul>
  );
};

export default MyQueue;
