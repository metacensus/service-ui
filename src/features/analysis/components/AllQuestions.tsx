import { EmptyState, SegmentedControl } from "@metacensus/library-ui";
import { useState } from "react";
import type { EvidenceQuestion } from "../model/evidenceQuestion";
import QuestionsByCategory from "./QuestionsByCategory";
import QuestionsByPerson from "./QuestionsByPerson";
import QuestionsByStatus from "./QuestionsByStatus";
import type { Person } from "./shared";

const VIEWS = [
  { value: "category", label: "By category" },
  { value: "status", label: "By status" },
  { value: "person", label: "By person" },
] as const;
type View = (typeof VIEWS)[number]["value"];

type Props = {
  topicId: string;
  userId: string | undefined;
  questions: readonly EvidenceQuestion[];
  people: readonly Person[];
  initialView?: View;
};

const AllQuestions = ({ topicId, userId, questions, people, initialView = "category" }: Props) => {
  const [view, setView] = useState<View>(initialView);
  if (questions.length === 0) {
    return <EmptyState>No evidence questions are stored for this topic yet.</EmptyState>;
  }
  return (
    <div className="mt-2 flex flex-col gap-4">
      <SegmentedControl label="Group questions" options={VIEWS} value={view} onChange={setView} />
      {view === "category" && <QuestionsByCategory topicId={topicId} questions={questions} people={people} userId={userId} />}
      {view === "status" && <QuestionsByStatus topicId={topicId} questions={questions} people={people} userId={userId} />}
      {view === "person" && <QuestionsByPerson topicId={topicId} questions={questions} people={people} userId={userId} />}
    </div>
  );
};

export default AllQuestions;
