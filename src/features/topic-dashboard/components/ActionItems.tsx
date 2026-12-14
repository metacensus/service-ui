import AsyncSection from "@/components/shared/AsyncSection";
import type { PaperRow } from "@/features/papers/data/papers";
import { useRouterLink } from "@/lib/routerLink";
import { Card, EmptyState, EntityRef, ErrorState, LoadingState } from "@metacensus/library-ui";
import type { PropRecord, VoteRecord } from "@metacensus/library-api";
import type { UseQueryResult } from "@tanstack/react-query";
import { actionItems, type ActionGroup } from "../model";

type ActionItemsProps = {
  topicId: string;
  userId: string | undefined;
  propsQuery: UseQueryResult<PropRecord[], Error>;
  myVotesQuery: UseQueryResult<VoteRecord[], Error>;
  papersQuery: UseQueryResult<PaperRow[], Error>;
  screeningQuery: UseQueryResult<PropRecord[], Error>;
};

const Groups = ({ groups }: { groups: ActionGroup[] }) => {
  const routerLink = useRouterLink();

  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => (
        <section key={group.category} className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">
            {group.category} ({group.items.length})
          </h3>
          <ul className="flex flex-col gap-1">
            {group.items.map((item) => (
              <li key={item.id}>
                <EntityRef kind={item.kind} {...routerLink(item.to)}>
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
const ActionItems = ({ topicId, userId, propsQuery, myVotesQuery, papersQuery, screeningQuery }: ActionItemsProps) => {
  const loading = <LoadingState label="Loading your action items" />;
  const failed = (query: { refetch: () => unknown }) => (
    <ErrorState onRetry={() => void query.refetch()}>Could not load your action items.</ErrorState>
  );
  const ready = { isEmpty: () => false, empty: null, loading };

  return (
    <Card title="Action items" level={2}>
      <AsyncSection query={propsQuery} {...ready} error={failed(propsQuery)}>
        {(props) => (
          <AsyncSection query={myVotesQuery} {...ready} error={failed(myVotesQuery)}>
            {(myVotes) => (
              <AsyncSection query={papersQuery} {...ready} error={failed(papersQuery)}>
                {(papers) => {
                  const groups = (screening: PropRecord[]) => actionItems(topicId, props, myVotes, papers, screening, userId);
                  return (
                    <AsyncSection
                      query={screeningQuery}
                      isEmpty={(screening) => groups(screening).length === 0}
                      empty={<EmptyState title="You're all caught up">No actions need your attention right now.</EmptyState>}
                      loading={loading}
                      error={failed(screeningQuery)}
                    >
                      {(screening) => <Groups groups={groups(screening)} />}
                    </AsyncSection>
                  );
                }}
              </AsyncSection>
            )}
          </AsyncSection>
        )}
      </AsyncSection>
    </Card>
  );
};

export default ActionItems;
