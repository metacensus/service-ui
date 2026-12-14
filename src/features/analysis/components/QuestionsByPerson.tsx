import { categoriesOf, stateFor, type EvidenceQuestion } from "../model/evidenceQuestion";
import { categoryHues } from "../model/colour";
import { CategoryMark, referenceCount, type Person } from "./shared";

type Props = { questions: readonly EvidenceQuestion[]; people: readonly Person[] };

const Tile = ({ q, hue }: { q: EvidenceQuestion; hue: string }) => (
  <li className="flex h-28 flex-col justify-between overflow-hidden rounded-md border p-2 text-sm" style={{ borderLeft: `4px solid ${hue}` }}>
    <p className="line-clamp-3">{q.text}</p>
    <p className="text-xs text-muted-foreground">
      {referenceCount(q.paperIds.length)} · <CategoryMark category={q.category} hue={hue} />
    </p>
  </li>
);

/** A column per member; fixed-size tiles stack low in it, open on the left and answered on the right. Every holder keeps their own tile. */
const QuestionsByPerson = ({ questions, people }: Props) => {
  const hues = categoryHues(categoriesOf(questions));
  return (
    <div className="flex gap-4 overflow-x-auto">
      {people.map((person) => {
        const mine = questions.filter((q) => stateFor(q, person.id));
        const open = mine.filter((q) => stateFor(q, person.id) === "held");
        const answered = mine.filter((q) => stateFor(q, person.id) === "answered");
        const lane = (label: string, list: EvidenceQuestion[]) => (
          <ul aria-label={`${person.name}, ${label}`} className="flex min-h-40 flex-1 flex-col-reverse justify-start gap-2">
            {list.map((q) => (
              <Tile key={q.id} q={q} hue={hues.get(q.category)!} />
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
