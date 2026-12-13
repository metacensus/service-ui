import AsyncSection from "@/components/shared/AsyncSection";
import { useRouterLink } from "@/lib/routerLink";
import { Card, EmptyState, EntityRef, ErrorState, LoadingState } from "@metacensus/library-ui";
import type { PropRecord } from "@metacensus/library-api";
import type { UseQueryResult } from "@tanstack/react-query";
import type { Paper } from "../../../../types/Paper";
import { actionItems, type ActionGroup, type ActionItem } from "../model";

type ActionItemsProps = {
  topicId: string;
  userId: string | undefined;
  propsQuery: UseQueryResult<PropRecord[], Error>;
  myVotesQuery: UseQueryResult<string[], Error>;
  papersQuery: UseQueryResult<Paper[], Error>;
};

const Groups = ({ topicId, groups }: { topicId: string; groups: ActionGroup[] }) => {
  const routerLink = useRouterLink();
  const target = (item: ActionItem) =>
    routerLink(
      item.kind === "Statement"
        ? `/topics/${topicId}/topic-consensus-statements`
        : `/topics/${topicId}/topic-papers/${item.id}`
    );

  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => (
        <section key={group.category} className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">
            {group.category} ({group.items.length})
          </h3>
          <ul className="flex flex-col gap-1">
            {group.items.map((item) => (
              <li key={`${item.kind}-${item.id}`}>
                <EntityRef kind={item.kind} {...target(item)}>
                  {item.label}
                </EntityRef>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};

/** What the user can act on in this topic, listed in place. */
const ActionItems = ({ topicId, userId, propsQuery, myVotesQuery, papersQuery }: ActionItemsProps) => {
  const loading = <LoadingState label="Loading your action items" />;
  const failed = (query: { refetch: () => unknown }) => (
    <ErrorState onRetry={() => void query.refetch()}>Could not load your action items.</ErrorState>
  );

  return (
    <Card title="Action items" level={2}>
      <AsyncSection query={propsQuery} isEmpty={() => false} empty={null} loading={loading} error={failed(propsQuery)}>
        {(props) => (
          <AsyncSection query={myVotesQuery} isEmpty={() => false} empty={null} loading={loading} error={failed(myVotesQuery)}>
            {(myVotes) => (
              <AsyncSection
                query={papersQuery}
                isEmpty={(papers) => actionItems(props, myVotes, papers, userId).length === 0}
                empty={<EmptyState title="You're all caught up">No actions need your attention right now.</EmptyState>}
                loading={loading}
                error={failed(papersQuery)}
              >
                {(papers) => <Groups topicId={topicId} groups={actionItems(props, myVotes, papers, userId)} />}
              </AsyncSection>
            )}
          </AsyncSection>
        )}
      </AsyncSection>
    </Card>
  );
};

export default ActionItems;
