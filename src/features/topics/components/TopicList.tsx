import { AskToJoin } from "@/features/members";
import { DataTable, EmptyState, type DataTableColumn } from "@metacensus/library-ui";
import type { TopicRecord } from "@metacensus/library-api";
import { Link, useNavigate } from "@tanstack/react-router";

export type TopicListProps = {
  topics: TopicRecord[];
  /** Each topic's member count by its id; a topic absent here is still counting. */
  memberCounts: Record<string, number>;
  loading: boolean;
  filter: string;
  onFilterChange: (filter: string) => void;
};

export function TopicList({ topics, memberCounts, loading, filter, onFilterChange }: TopicListProps) {
  const navigate = useNavigate();

  const columns: DataTableColumn<TopicRecord>[] = [
    {
      key: "name",
      header: "Topic",
      value: (topic) => `${topic.name} ${topic.description}`,
      sortable: true,
      render: (topic) => (
        <>
          <Link className="font-semibold" to="/topics/$topicId/topic-dashboard" params={{ topicId: topic.id }}>
            {topic.name}
          </Link>
          <p className="text-sm text-muted-foreground line-clamp-2">{topic.description}</p>
        </>
      ),
    },
    {
      key: "created",
      header: "Created",
      value: (topic) => topic.recorded ?? "",
      sortable: true,
      render: (topic) => (topic.recorded ? new Date(topic.recorded).toLocaleDateString() : "—"),
    },
    {
      key: "members",
      header: "Members",
      value: (topic) => memberCounts[topic.id] ?? 0,
      sortable: true,
      render: (topic) => memberCounts[topic.id] ?? "—",
    },
    { key: "join", header: "Joining", value: () => "", render: (topic) => <AskToJoin topicId={topic.id} /> },
  ];

  return (
    <DataTable
      label="Topics"
      filterLabel="Search topics"
      rows={topics}
      columns={columns}
      rowKey={(topic) => topic.id}
      filter={filter}
      onFilterChange={onFilterChange}
      loading={loading}
      empty={<EmptyState title="No topics yet">Create a topic to start a review.</EmptyState>}
      onOpen={(topic) =>
        void navigate({ to: "/topics/$topicId/topic-dashboard", params: { topicId: topic.id } })
      }
    />
  );
}
