import { DataTable, type DataTableColumn } from "@metacensus/library-ui";
import { categoryHues } from "../model/colour";
import { categoriesOf, stateOf, type EvidenceQuestion } from "../model/evidenceQuestion";
import { CategoryMark, holderNames, QuestionLink, StateChip, type Person } from "./shared";

type Props = {
  topicId: string;
  questions: readonly EvidenceQuestion[];
  people: readonly Person[];
  userId: string | undefined;
};

const QuestionsByCategory = ({ topicId, questions, people, userId }: Props) => {
  const hues = categoryHues(questions);
  const columns: DataTableColumn<EvidenceQuestion>[] = [
    {
      key: "text",
      header: "Question",
      sortable: true,
      value: (q) => q.text,
      render: (q) => <QuestionLink topicId={topicId} question={q} userId={userId} />,
    },
    { key: "papers", header: "References", sortable: true, value: (q) => q.paperIds.length },
    { key: "state", header: "Status", value: (q) => stateOf(q), render: (q) => <StateChip state={stateOf(q)} /> },
    { key: "holders", header: "Held by", value: (q) => holderNames(q, people) },
  ];

  return (
    <div className="flex flex-col gap-6">
      {categoriesOf(questions).map((category) => (
        <section key={category} aria-label={category} className="flex flex-col gap-2">
          <h3 className="font-bold">
            <CategoryMark category={category} hue={hues.get(category)!} />
          </h3>
          <DataTable
            label={`${category} questions`}
            rows={questions.filter((q) => q.category === category)}
            columns={columns}
            rowKey={(q) => q.id}
            filterLabel={`Filter ${category} questions`}
          />
        </section>
      ))}
    </div>
  );
};

export default QuestionsByCategory;
