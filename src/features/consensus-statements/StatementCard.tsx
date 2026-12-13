import VoteBar from "@/components/partials/VoteBar";
import { tallyVotes } from "@/components/partials/voteTally";
import formatIsoDate from "@/functions/formatIsoDate";
import { useVotes } from "@/hooks/useProps";
import { findVoteForUser } from "@/lib/entityId";
import type { VoteRecord } from "@metacensus/library-api";
import { Button, Card, Chip, ErrorState, LoadingState } from "@metacensus/library-ui";
import { useState } from "react";
import type { Prop } from "../../../types/Prop";
import { positionOf } from "./positions";
import { VoteDialog } from "./VoteDialog";
import { VotesDrawer } from "./VotesDrawer";

type StatementCardViewProps = {
  statement: Prop;
  votes: readonly VoteRecord[] | undefined;
  status: "pending" | "error" | "success";
  error?: string;
  onRetry: () => void;
  mine: VoteRecord | undefined;
  onVote: () => void;
  onViewVotes: () => void;
};

export function StatementCardView({
  statement,
  votes,
  status,
  error,
  onRetry,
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
          <Button variant="text" disabled={!votes?.length} onClick={onViewVotes}>
            View votes
          </Button>
        </>
      }
    >
      {status === "pending" ? (
        <LoadingState label="Loading votes" lines={1} />
      ) : status === "error" ? (
        <ErrorState onRetry={onRetry}>
          Could not load the votes: {error}
        </ErrorState>
      ) : (
        <VoteBar tally={tallyVotes(votes ?? [])} />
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
        votes={votes.data}
        status={votes.status}
        error={votes.error?.message}
        onRetry={() => void votes.refetch()}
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
