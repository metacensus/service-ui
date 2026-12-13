import VoteBar from "@/components/partials/VoteBar";
import { tallyVotes } from "@/components/partials/voteTally";
import formatIsoDate from "@/functions/formatIsoDate";
import { useVotes } from "@/hooks/useProps";
import { findVoteForUser } from "@/lib/entityId";
import type { VoteRecord } from "@metacensus/library-api";
import { Button, Card, Chip, ErrorState, LoadingState } from "@metacensus/library-ui";
import type { UseQueryResult } from "@tanstack/react-query";
import { useState } from "react";
import type { Prop } from "../../../types/Prop";
import { positionOf } from "./positions";
import { VoteDialog } from "./VoteDialog";
import { VotesDrawer } from "./VotesDrawer";

type StatementCardViewProps = {
  statement: Prop;
  votes: UseQueryResult<VoteRecord[]>;
  mine: VoteRecord | undefined;
  onVote: () => void;
  onViewVotes: () => void;
};

/** One statement: its text, its tally, the caller's own position, and the ways to vote and to read the votes. */
export function StatementCardView({
  statement,
  votes,
  mine,
  onVote,
  onViewVotes,
}: StatementCardViewProps) {
  const own = mine && positionOf(mine.position);
  return (
    <Card
      level={2}
      title={statement.description}
      meta={statement.recorded && `Proposed ${formatIsoDate(statement.recorded)}`}
      tags={own && <Chip family={own.chip}>Your vote: {own.label}</Chip>}
      actions={
        <>
          <Button variant="secondary" onClick={onVote}>
            {mine ? "Change your vote" : "Vote"}
          </Button>
          <Button variant="text" disabled={!votes.data?.length} onClick={onViewVotes}>
            View votes
          </Button>
        </>
      }
    >
      {votes.isPending ? (
        <LoadingState label="Loading votes" lines={1} />
      ) : votes.isError ? (
        <ErrorState onRetry={() => votes.refetch()}>
          Could not load the votes: {votes.error.message}
        </ErrorState>
      ) : (
        <VoteBar tally={tallyVotes(votes.data)} />
      )}
    </Card>
  );
}

type StatementCardProps = {
  topicId: string;
  statement: Prop;
  userId: string | undefined;
};

export function StatementCard({ topicId, statement, userId }: StatementCardProps) {
  const votes = useVotes(topicId, statement.id);
  const [voting, setVoting] = useState(false);
  const [viewing, setViewing] = useState(false);
  const mine = findVoteForUser(votes.data, userId);

  return (
    <>
      <StatementCardView
        statement={statement}
        votes={votes}
        mine={mine}
        onVote={() => setVoting(true)}
        onViewVotes={() => setViewing(true)}
      />
      <VoteDialog
        open={voting}
        onClose={() => setVoting(false)}
        topicId={topicId}
        statement={statement}
        userId={userId}
        mine={mine}
      />
      <VotesDrawer
        open={viewing}
        onClose={() => setViewing(false)}
        statement={statement}
        votes={votes.data ?? []}
      />
    </>
  );
}
