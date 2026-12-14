import AsyncSection from "@/components/shared/AsyncSection";
import type { PaperRow } from "@/features/papers/data/papers";
import { byPaper, SCREENINGS, stageOf } from "@/features/papers/model/screening";
import type { PropRecord } from "@metacensus/library-api";
import { Button, Card, DescriptionList, EmptyState, ErrorState, LoadingState } from "@metacensus/library-ui";
import type { UseQueryResult } from "@tanstack/react-query";

type PapersProps = {
  papersQuery: UseQueryResult<PaperRow[], Error>;
  screeningQuery: UseQueryResult<PropRecord[], Error>;
  onBulkImport: () => void;
  onSubmit: () => void;
};

/** Each paper counted at the furthest screening proposed for it, in the order a paper passes them; a paper with none is not yet screened. */
const countByStage = (papers: readonly PaperRow[], screening: readonly PropRecord[]) => {
  const screenings = byPaper(screening);
  const stages = papers.map((paper) => stageOf(screenings.get(paper.id) ?? []));
  const at = (stage: string) => stages.filter((s) => s === stage).length;
  return [
    { label: "Not yet screened", value: stages.filter((s) => !SCREENINGS.some((screened) => screened.stage === s)).length },
    ...SCREENINGS.map(({ label, stage }) => ({ label, value: at(stage) })),
  ];
};

/** How many of the topic's papers sit at each screening stage. */
const Papers = ({ papersQuery, screeningQuery, onBulkImport, onSubmit }: PapersProps) => {
  const failed = (query: { refetch: () => unknown }) => (
    <ErrorState onRetry={() => void query.refetch()}>Could not load the papers.</ErrorState>
  );
  const loading = <LoadingState label="Loading the papers" />;

  return (
    <Card
      title="Papers"
      level={2}
      actions={
        <>
          <Button variant="secondary" onClick={onBulkImport}>
            Import from PubMed
          </Button>
          <Button variant="secondary" onClick={onSubmit}>
            Add paper
          </Button>
        </>
      }
    >
      <AsyncSection
        query={papersQuery}
        isEmpty={(papers) => papers.length === 0}
        empty={<EmptyState>No papers have been submitted to this topic yet.</EmptyState>}
        loading={loading}
        error={failed(papersQuery)}
      >
        {(papers) => (
          <AsyncSection query={screeningQuery} isEmpty={() => false} empty={null} loading={loading} error={failed(screeningQuery)}>
            {(screening) => <DescriptionList items={countByStage(papers, screening)} />}
          </AsyncSection>
        )}
      </AsyncSection>
    </Card>
  );
};

export default Papers;
