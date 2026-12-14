import VoteBar from "@/components/partials/VoteBar";
import { tallyVotes } from "@/components/partials/voteTally";
import AsyncSection from "@/components/shared/AsyncSection";
import { Button, Card, EmptyState, ErrorState, LoadingState } from "@metacensus/library-ui";
import type { PropRecord, VoteRecord } from "@metacensus/library-api";
import type { UseQueryResult } from "@tanstack/react-query";
import { questionOf } from "../model";

type QuestionProps = {
  propsQuery: UseQueryResult<PropRecord[], Error>;
  votesQuery: UseQueryResult<VoteRecord[], Error>;
  onPropose: () => void;
};

/** The question the topic answers, and how its votes split. */
const Question = ({ propsQuery, votesQuery, onPropose }: QuestionProps) => (
  <Card title="Scientific question" level={2}>
    <AsyncSection
      query={propsQuery}
      isEmpty={(props) => !questionOf(props)}
      empty={
        <EmptyState action={<Button variant="secondary" onClick={onPropose}>Propose a scientific question</Button>}>
          No scientific question has been set for this topic.
        </EmptyState>
      }
      loading={<LoadingState label="Loading the question" />}
      error={<ErrorState onRetry={() => void propsQuery.refetch()}>Could not load the scientific question.</ErrorState>}
    >
      {(props) => (
        <div className="flex flex-col gap-4">
          <p className="text-xl font-semibold leading-snug">{questionOf(props)?.description}</p>
          <AsyncSection
            query={votesQuery}
            isEmpty={() => false}
            empty={null}
            loading={<LoadingState label="Loading the votes" lines={1} />}
            error={<ErrorState onRetry={() => void votesQuery.refetch()}>Could not load the votes on this question.</ErrorState>}
            className="max-w-xl"
          >
            {(votes) => <VoteBar tally={tallyVotes(votes)} />}
          </AsyncSection>
        </div>
      )}
    </AsyncSection>
  </Card>
);

export default Question;
