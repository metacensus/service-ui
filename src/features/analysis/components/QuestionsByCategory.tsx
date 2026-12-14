import type { Question } from "@metacensus/library-api";
import { DataTable, type DataTableColumn } from "@metacensus/library-ui";
import { categoryHues } from "../model/colour";
import { categoriesOf, stateOf } from "../model/evidenceQuestion";
import { CategoryMark, ClaimSection, holderNames, HoldButton, QuestionLink, StateChip, type Person } from "./shared";

type Props = {
  topicId: string;
  questions: readonly Question[];
  people: readonly Person[];
  userId: string | undefined;
};

const QuestionsByCategory = ({ topicId, questions, people, userId }: Props) => {
  const hues = categoryHues(questions);
  const inCategory = (category: string) => questions.filter((q) => q.category === category);
  const columns: DataTableColumn<Question>[] = [
    {
      key: "text",
      header: "Question",
      sortable: true,
      value: (q) => q.text,
      render: (q) => <QuestionLink topicId={topicId} question={q} />,
    },
    { key: "papers", header: "References", sortable: true, value: (q) => q.paperIds.length },
    { key: "state", header: "Status", value: (q) => stateOf(q), render: (q) => <StateChip state={stateOf(q)} /> },
    { key: "holders", header: "Held by", value: (q) => holderNames(q, people) },
    { key: "hold", header: "Claim", value: () => "", render: (q) => <HoldButton topicId={topicId} question={q} userId={userId} /> },
  ];

  return (
    <div className="flex flex-col gap-6">
      {categoriesOf(questions).map((category) => (
        <section key={category} aria-label={category} className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <h3 className="font-bold">
              <CategoryMark category={category} hue={hues.get(category)!} />
            </h3>
            <ClaimSection topicId={topicId} category={category} questions={inCategory(category)} userId={userId} />
          </div>
          <DataTable
            label={`${category} questions`}
            rows={inCategory(category)}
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
