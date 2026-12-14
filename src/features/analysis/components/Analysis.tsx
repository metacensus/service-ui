import type { ReactNode } from "react";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@metacensus/library-ui";
import CreateMetaAnalysisQuestion from "@/components/forms/CreateMetaAnalysisQuestion/CreateMetaAnalysisQuestion";
import { useSelf } from "@/hooks/useGetUserId";
import { useProps } from "@/hooks/useProps";
import { memberName, useTopicMembers } from "@/features/members";
import { questionOf } from "@/features/topic-dashboard";
import { notServed, useEvidenceQuestions } from "../hooks/useEvidenceQuestions";
import AllQuestions from "./AllQuestions";
import MyQueue from "./MyQueue";

const noop = () => {};

type LoadedProps = {
  pending: boolean;
  failed: boolean;
  unserved: boolean;
  onRetry: () => void;
  loading: string;
  error: string;
  children: ReactNode;
};

const Loaded = ({ pending, failed, unserved, onRetry, loading, error, children }: LoadedProps) =>
  pending ? (
    <LoadingState label={loading} lines={2} />
  ) : unserved ? (
    <ErrorState onRetry={onRetry}>Evidence questions are not available yet.</ErrorState>
  ) : failed ? (
    <ErrorState onRetry={onRetry}>{error}</ErrorState>
  ) : (
    children
  );

const Analysis = ({ topicId }: { topicId: string }) => {
  const { data, isPending, isError, refetch } = useProps(topicId);
  const question = data ? questionOf(data) : undefined;
  const questions = useEvidenceQuestions(topicId);
  const { members } = useTopicMembers(topicId);
  const self = useSelf();
  const people = (members ?? []).map((m) => ({ id: m.id, name: memberName(m) }));

  return (
    <article className="mt-6 flex flex-col gap-6">
      <PageHeader title="Analysis" />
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
        <Loaded
          pending={questions.isPending}
          failed={questions.isError}
          unserved={notServed(questions.error)}
          onRetry={() => void questions.refetch()}
          loading="Loading the questions"
          error="The evidence questions could not be loaded."
        >
          <AllQuestions topicId={topicId} questions={questions.data ?? []} people={people} userId={self.data?.id} />
        </Loaded>
      </section>
      <section aria-labelledby="analysis-queue">
        <h2 id="analysis-queue" className="text-lg font-bold">
          My queue
        </h2>
        <Loaded
          pending={questions.isPending || self.isPending}
          failed={questions.isError || self.isError}
          unserved={notServed(questions.error)}
          onRetry={() => {
            void questions.refetch();
            void self.refetch();
          }}
          loading="Loading your queue"
          error="Your queue could not be loaded."
        >
          <MyQueue topicId={topicId} questions={questions.data ?? []} userId={self.data?.id} />
        </Loaded>
      </section>
      <section aria-labelledby="analysis-found">
        <h2 id="analysis-found" className="text-lg font-bold">
          What the papers found
        </h2>
        <EmptyState>Results across the papers appear here once their analyses are run.</EmptyState>
      </section>
    </article>
  );
};

export default Analysis;
