import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  type DataTableColumn,
  type LinkProps,
} from "@metacensus/library-ui";
import { type TopicRef, type TopicRow } from "./model";

export type DashboardState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; name?: string; rows: TopicRow[]; recent: TopicRef[] };

type Link = (to: string) => { href: string; linkProps: LinkProps };

const joinedDate = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

const topicPath = (id: string) => `/topics/${id}/topic-dashboard`;

export function DashboardView({
  state,
  link,
  onRetry,
}: {
  state: DashboardState;
  link: Link;
  onRetry: () => void;
}) {
  if (state.kind === "loading") return <LoadingState label="Loading your dashboard" />;
  if (state.kind === "error")
    return <ErrorState onRetry={onRetry}>Your dashboard did not load.</ErrorState>;

  const columns: DataTableColumn<TopicRow>[] = [
    {
      key: "name",
      header: "Topic",
      sortable: true,
      render: (row) => {
        const { href, linkProps } = link(topicPath(row.id));
        return (
          <a href={href} {...linkProps}>
            {row.name}
          </a>
        );
      },
    },
    {
      key: "awaiting",
      header: "Awaiting your vote",
      sortable: true,
      value: (row) => row.awaiting ?? -1,
      render: (row) => row.awaiting ?? "—",
    },
    {
      key: "joined",
      header: "Joined",
      sortable: true,
      value: (row) => row.joined ?? "",
      render: (row) => (row.joined ? joinedDate.format(new Date(row.joined)) : "—"),
    },
  ];

  const topics = link("/topics");
  return (
    <>
      <PageHeader title={state.name ? `Hello, ${state.name}` : "Hello"} />
      {state.rows.length === 0 ? (
        <EmptyState
          title="View Topics"
          action={
            <Button variant="primary" href={topics.href} {...topics.linkProps}>
              Go to Topics
            </Button>
          }
        >
          Open a topic to explore and review the results of peer-reviewed papers.
        </EmptyState>
      ) : (
        <DataTable
          label="Topics"
          filterLabel="Filter topics"
          rows={state.rows}
          columns={columns}
          rowKey={(row) => row.id}
        />
      )}
      {state.recent.length > 0 && (
        <section aria-labelledby="recently-viewed">
          <h2 id="recently-viewed">Recently viewed</h2>
          <ul>
            {state.recent.map((topic) => {
              const { href, linkProps } = link(topicPath(topic.id));
              return (
                <li key={topic.id}>
                  <a href={href} {...linkProps}>
                    {topic.name}
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
