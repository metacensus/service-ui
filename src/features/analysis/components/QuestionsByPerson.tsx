import { heldBy, type EvidenceQuestion } from "../model/evidenceQuestion";
import { categoryHues } from "../model/colour";
import { CategoryMark, QuestionLink, referenceCount, type Person } from "./shared";

type Props = {
  topicId: string;
  questions: readonly EvidenceQuestion[];
  people: readonly Person[];
  userId: string | undefined;
};

const Tile = ({
  topicId,
  q,
  hue,
  userId,
}: {
  topicId: string;
  q: EvidenceQuestion;
  hue: string;
  userId: string | undefined;
}) => (
  <li className="flex h-28 flex-col justify-between overflow-hidden rounded-md border p-2 text-sm" style={{ borderLeft: `4px solid ${hue}` }}>
    <p className="line-clamp-3">
      <QuestionLink topicId={topicId} question={q} userId={userId} />
    </p>
    <p className="text-xs text-muted-foreground">
      {referenceCount(q.paperIds.length)} · <CategoryMark category={q.category} hue={hue} />
    </p>
  </li>
);

/** Fixed-size tiles stack low in a member's column, open on the left and answered on the right. */
const QuestionsByPerson = ({ topicId, questions, people, userId }: Props) => {
  const hues = categoryHues(questions);
  return (
    <div className="flex gap-4 overflow-x-auto">
      {people.map((person) => {
        const { open, answered } = heldBy(questions, person.id);
        const lane = (label: string, list: EvidenceQuestion[]) => (
          <ul aria-label={`${person.name}, ${label}`} className="flex min-h-40 flex-1 flex-col-reverse justify-start gap-2">
            {list.map((q) => (
              <Tile key={q.id} topicId={topicId} q={q} hue={hues.get(q.category)!} userId={userId} />
            ))}
          </ul>
        );
        return (
          <section key={person.id} aria-label={person.name} className="flex min-w-72 flex-1 flex-col gap-2">
            <h3 className="font-bold">{person.name}</h3>
            <div className="flex flex-1 items-end gap-2">
              {lane("open", open)}
              {lane("answered", answered)}
            </div>
          </section>
        );
      })}
    </div>
  );
};

export default QuestionsByPerson;
