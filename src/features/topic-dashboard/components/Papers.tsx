import AsyncSection from "@/components/shared/AsyncSection";
import { getPaperStatusCount } from "@/functions/getPaperStatusCount";
import { Button, Card, DescriptionList, EmptyState, ErrorState, LoadingState } from "@metacensus/library-ui";
import type { UseQueryResult } from "@tanstack/react-query";
import type { Paper, PaperStatus } from "../../../../types/Paper";

const STATUSES: [PaperStatus, string][] = [
  ["Pending Review", "Pending review"],
  ["Being Reviewed", "In review"],
  ["Pending Approval", "Pending approval"],
  ["Accepted", "Finished"],
  ["Rejected", "Rejected"],
];

type PapersProps = {
  papersQuery: UseQueryResult<Paper[], Error>;
  onBulkImport: () => void;
  onSubmit: () => void;
};

/** How many of the topic's papers sit at each status. */
const Papers = ({ papersQuery, onBulkImport, onSubmit }: PapersProps) => (
  <Card
    title="Papers"
    level={2}
    actions={
      <>
        <Button variant="secondary" onClick={onBulkImport}>
          Bulk import
        </Button>
        <Button variant="secondary" onClick={onSubmit}>
          Submit paper
        </Button>
      </>
    }
  >
    <AsyncSection
      query={papersQuery}
      isEmpty={(papers) => papers.length === 0}
      empty={<EmptyState>No papers have been submitted to this topic yet.</EmptyState>}
      loading={<LoadingState label="Loading the papers" />}
      error={<ErrorState onRetry={() => void papersQuery.refetch()}>Could not load the papers.</ErrorState>}
    >
      {(papers) => (
        <DescriptionList
          items={STATUSES.map(([status, label]) => ({ label, value: getPaperStatusCount(papers, status) }))}
        />
      )}
    </AsyncSection>
  </Card>
);

export default Papers;
