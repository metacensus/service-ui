import { EmptyState, ErrorState, LoadingState } from "@metacensus/library-ui";
import CreateMetaAnalysisQuestion from "@/components/forms/CreateMetaAnalysisQuestion/CreateMetaAnalysisQuestion";
import { useSelf } from "@/hooks/useGetUserId";
import { useProps } from "@/hooks/useProps";
import { memberName, useTopicMembers } from "@/features/members";
import { questionOf } from "@/features/topic-dashboard";
import { useEvidenceQuestions } from "../hooks/useEvidenceQuestions";
import AllQuestions from "./AllQuestions";
import MyQueue from "./MyQueue";

const noop = () => {};

const Analysis = ({ topicId }: { topicId: string }) => {
  const { data, isPending, isError, refetch } = useProps(topicId);
  const question = data ? questionOf(data) : undefined;
  const questions = useEvidenceQuestions(topicId);
  const { members } = useTopicMembers(topicId);
  const selfQuery = useSelf();
  const self = selfQuery.data;
  const people = (members ?? []).map((m) => ({ id: m.id, name: memberName(m) }));

  return (
    <article className="mt-6 flex flex-col gap-6">
      <section aria-labelledby="analysis-question">
        <h2 id="analysis-question" className="text-lg font-bold">
          The question
        </h2>
        {isPending ? (
          <LoadingState label="Loading the question" lines={2} />
        ) : isError ? (
          <ErrorState onRetry={() => void refetch()}>
            The question could not be loaded.
          </ErrorState>
        ) : question ? (
          <p className="mt-2">{question.description}</p>
        ) : (
          <div className="mt-2 max-w-xl">
            <p className="mb-2 text-sm text-muted-foreground">
              This topic has no question yet. Propose one to begin.
            </p>
            <CreateMetaAnalysisQuestion
              topicId={topicId}
              setDrawerOpen={noop}
            />
          </div>
        )}
      </section>
      <section aria-labelledby="analysis-all">
        <h2 id="analysis-all" className="text-lg font-bold">
          All questions
        </h2>
        {questions.isPending ? (
          <LoadingState label="Loading the questions" lines={2} />
        ) : questions.isError ? (
          <ErrorState onRetry={() => void questions.refetch()}>
            The evidence questions could not be loaded.
          </ErrorState>
        ) : (
          <AllQuestions questions={questions.data} people={people} />
        )}
      </section>
      <section aria-labelledby="analysis-queue">
        <h2 id="analysis-queue" className="text-lg font-bold">
          My queue
        </h2>
        {questions.isPending || selfQuery.isPending ? (
          <LoadingState label="Loading your queue" lines={2} />
        ) : questions.isError || selfQuery.isError ? (
          <ErrorState
            onRetry={() => {
              void questions.refetch();
              void selfQuery.refetch();
            }}
          >
            Your queue could not be loaded.
          </ErrorState>
        ) : (
          <MyQueue questions={questions.data} userId={self?.id} />
        )}
      </section>
      <section aria-labelledby="analysis-found">
        <h2 id="analysis-found" className="text-lg font-bold">
          What the papers found
        </h2>
        <EmptyState>
          No run&rsquo;s results are stored for this topic yet.
        </EmptyState>
      </section>
    </article>
  );
};

export default Analysis;
