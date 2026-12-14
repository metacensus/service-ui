import { useGetUserId } from "@/hooks/useGetUserId";
import { isMember, useTopicMembers, useUsers } from "@/features/members";
import { useProps, useTopicVotes } from "@/hooks/useProps";
import { sameEntityId } from "@/lib/entityId";
import { useTopic } from "@/hooks/useTopics";
import { Button, EmptyState, ErrorState, LoadingState } from "@metacensus/library-ui";
import { useState } from "react";
import { statementsOf } from "./positions";
import { ProposeStatementDialog } from "./ProposeStatementDialog";
import { StatementCard } from "./StatementCard";

export function ConsensusStatementsPage({ topicId }: { topicId: string }) {
  const props = useProps(topicId);
  const votes = useTopicVotes(topicId);
  const users = useUsers();
  const topic = useTopic(topicId);
  const { userId } = useGetUserId();
  const members = useTopicMembers(topicId).data;
  const member = !!members && !!userId && isMember(members, userId);
  const [proposing, setProposing] = useState(false);

  const statements = props.data ? statementsOf(props.data) : [];

  return (
    <div className="mt-6 grid gap-4">
      {member && (
        <div className="flex justify-end">
          <Button onClick={() => setProposing(true)}>Propose a statement</Button>
        </div>
      )}

      {props.isPending ? (
        <LoadingState label="Loading statements" />
      ) : props.isError ? (
        <ErrorState onRetry={() => props.refetch()}>
          Could not load this topic&apos;s statements: {props.error.message}
        </ErrorState>
      ) : statements.length === 0 ? (
        <EmptyState title="No statements yet">
          {member
            ? "Propose a statement for the topic's members to vote on."
            : "The topic's members propose statements to vote on."}
        </EmptyState>
      ) : (
        <ul className="grid gap-4">
          {statements.map((statement) => (
            <li key={statement.id}>
              <StatementCard
                topicId={topicId}
                statement={statement}
                author={users.data?.find((user) => sameEntityId(user.id, statement.authorId))?.name}
                votes={votes}
                userId={userId}
              />
            </li>
          ))}
        </ul>
      )}

      <ProposeStatementDialog
        open={proposing}
        onClose={() => setProposing(false)}
        topicId={topicId}
        topicName={topic.data?.name}
      />
    </div>
  );
}
