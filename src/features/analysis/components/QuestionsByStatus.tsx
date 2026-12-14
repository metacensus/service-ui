import { EmptyState } from "@metacensus/library-ui";
import { categoriesOf, QUESTION_STATES, groupBy, stateLabel, stateOf, type EvidenceQuestion } from "../model/evidenceQuestion";
import { categoryHues } from "../model/colour";
import { CategoryMark, referenceCount, StateChip, type Person } from "./shared";

type Props = { questions: readonly EvidenceQuestion[]; people: readonly Person[] };

/** Three bands: unclaimed, held, answered. */
const QuestionsByStatus = ({ questions, people }: Props) => {
  const bands = groupBy(questions, QUESTION_STATES, stateOf);
  const hues = categoryHues(categoriesOf(questions));
  const names = new Map(people.map((p) => [p.id, p.name]));
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {QUESTION_STATES.map((state) => (
        <section key={state} aria-label={stateLabel[state]} className="flex flex-col gap-2">
          <h4 className="flex items-center gap-2 font-bold">
            <StateChip state={state} />
            <span className="text-sm text-muted-foreground">{bands[state].length}</span>
          </h4>
          {bands[state].length === 0 ? (
            <EmptyState>{`No ${stateLabel[state].toLowerCase()} questions.`}</EmptyState>
          ) : (
            <ul className="flex flex-col gap-2">
              {bands[state].map((q) => (
                <li key={q.id} className="rounded-md border p-3" style={{ borderLeft: `4px solid ${hues.get(q.category)}` }}>
                  <p>{q.text}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    <CategoryMark category={q.category} hue={hues.get(q.category)!} />
                    {` · ${referenceCount(q.paperIds.length)}`}
                    {q.holders.length > 0 &&
                      ` · ${q.holders.map((h) => names.get(h.userId) ?? h.userId).join(", ")}`}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
};

export default QuestionsByStatus;
