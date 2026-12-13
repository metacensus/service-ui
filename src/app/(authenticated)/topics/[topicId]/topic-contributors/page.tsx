import {
  memberName,
  useTopicMembers,
  type TopicMember,
} from "@/features/members";
import {
  DataTable,
  ErrorState,
  type DataTableColumn,
} from "@metacensus/library-ui";

interface Props {
  params: { topicId: string };
}

const date = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

const columns: DataTableColumn<TopicMember>[] = [
  { key: "name", header: "Name", value: memberName, sortable: true },
  {
    key: "email",
    header: "Email",
    value: (member) => member.user?.email ?? "",
    sortable: true,
  },
  {
    key: "joined",
    header: "Joined",
    value: (member) => member.joined ?? "",
    render: (member) => (member.joined ? date.format(new Date(member.joined)) : ""),
    sortable: true,
  },
];

const TopicContributors = ({ params }: Props) => {
  const { members, isPending, isError, refetch } = useTopicMembers(params.topicId);

  return (
    <div className="w-full flex flex-col mt-6">
      {isError && !members ? (
        <ErrorState onRetry={() => refetch()}>
          The contributors did not load.
        </ErrorState>
      ) : (
        <DataTable
          label="Contributors"
          filterLabel="Filter contributors"
          rows={members ?? []}
          columns={columns}
          rowKey={(member) => member.id}
          defaultSort={{ column: "joined", direction: "ascending" }}
          loading={isPending}
          empty="No one has joined this topic yet."
        />
      )}
    </div>
  );
};

export default TopicContributors;
