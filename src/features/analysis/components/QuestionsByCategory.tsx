import { Button, DataTable, type DataTableColumn } from "@metacensus/library-ui";
import { useId, useState } from "react";
import { categoryHues } from "../model/colour";
import { categoriesOf, stateOf, type EvidenceQuestion } from "../model/evidenceQuestion";
import { CategoryMark, CLAIM_REASON, StateChip, type Person } from "./shared";

type Props = { questions: readonly EvidenceQuestion[]; people: readonly Person[] };

/** One table per category: a section's claim above it and a tick on each row. Ticking is local; the claim waits for its route. */
const QuestionsByCategory = ({ questions, people }: Props) => {
  const categories = categoriesOf(questions);
  const hues = categoryHues(categories);
  const names = new Map(people.map((p) => [p.id, p.name]));
  const reason = useId();
  const [ticked, setTicked] = useState<string[]>([]);

  const columns: DataTableColumn<EvidenceQuestion>[] = [
    { key: "text", header: "Question", sortable: true, value: (q) => q.text },
    { key: "papers", header: "References", sortable: true, value: (q) => q.paperIds.length },
    { key: "state", header: "Status", value: (q) => stateOf(q), render: (q) => <StateChip state={stateOf(q)} /> },
    {
      key: "holders",
      header: "Held by",
      value: (q) => q.holders.map((h) => names.get(h.userId) ?? h.userId).join(", "),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <p id={reason} className="text-sm text-muted-foreground">
        {CLAIM_REASON}
      </p>
      {categories.map((category) => {
        const rows = questions.filter((q) => q.category === category);
        const mine = rows.filter((q) => ticked.includes(q.id));
        return (
          <section key={category} aria-label={category} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-bold">
                <CategoryMark category={category} hue={hues.get(category)!} />
              </h4>
              <div className="flex gap-2">
                <Button variant="secondary" aria-disabled aria-describedby={reason}>
                  {`Claim ${category}`}
                </Button>
                <Button variant="secondary" aria-disabled aria-describedby={reason}>
                  {`Claim ${mine.length} ticked`}
                </Button>
              </div>
            </div>
            <DataTable
              label={`${category} questions`}
              rows={rows}
              columns={columns}
              rowKey={(q) => q.id}
              selectable
              selected={ticked.filter((id) => rows.some((q) => q.id === id))}
              onSelectedChange={(keys) =>
                setTicked((held) => [
                  ...held.filter((id) => !rows.some((q) => q.id === id)),
                  ...keys.map(String),
                ])
              }
              filterLabel={`Filter ${category} questions`}
            />
          </section>
        );
      })}
    </div>
  );
};

export default QuestionsByCategory;
