import { useUsers } from "@/features/members";
import {
  DataTable,
  ErrorState,
  PageHeader,
  type DataTableColumn,
} from "@metacensus/library-ui";
import type { UserRecord } from "@metacensus/library-api";

const UNNAMED = "Unnamed contributor";

const columns: DataTableColumn<UserRecord>[] = [
  // A user's email is theirs to share: the page names them and never shows it.
  { key: "name", header: "Name", value: (user) => user.name || UNNAMED, sortable: true },
  { key: "country", header: "Country", sortable: true, facet: true },
];

const Contributors = () => {
  const { data, isPending, isError, refetch } = useUsers();

  return (
    <div className="flex flex-col gap-4 mt-6">
      <PageHeader title="Contributors" />
      {isError && !data ? (
        <ErrorState onRetry={() => refetch()}>
          The contributors did not load.
        </ErrorState>
      ) : (
        <DataTable
          label="Contributors"
          filterLabel="Filter contributors"
          rows={data ?? []}
          columns={columns}
          rowKey={(user) => user.id}
          defaultSort={{ column: "name", direction: "ascending" }}
          loading={isPending}
          empty="No contributors yet."
        />
      )}
    </div>
  );
};

export default Contributors;
