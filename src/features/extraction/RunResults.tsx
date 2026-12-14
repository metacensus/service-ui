import {
  Card,
  Chip,
  DescriptionList,
  EmptyState,
  ErrorState,
  LoadingState,
  SourceRef,
  type Evidence,
} from "@metacensus/library-ui";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/apiClient";
import { isRefusal, refusal } from "@/features/analysis/model/refusal";
import type { ResultRow, ReviewItem } from "@metacensus/library-api";
import {
  latestResultsPaper,
  cellSubject,
  itemSubject,
  readRunResults,
  runEvidence,
  runResultsUnavailable,
  cellText,
  type RunResultsData,
} from "./runModel";

type RunResultsProps = {
  topicId: string;
  paperId: string;
  paperTitle: string;
};

function Row({ row, evidence }: { row: ResultRow; evidence: Evidence }) {
  return (
    <div className={row.parentKey ? "ml-6" : undefined}>
      <Card
        level={3}
        title={row.entity}
        meta={row.parentKey ? `${row.key}, within ${row.parentKey}` : row.key}
      >
        <DescriptionList
          items={row.cells.map((cell) => ({
            label: cell.field,
            value: (
              <SourceRef evidence={evidence} subject={cellSubject(row.key, cell.field)}>
                {cellText(cell)}
              </SourceRef>
            ),
          }))}
        />
      </Card>
    </div>
  );
}

function ReviewItemCard({ item, evidence }: { item: ReviewItem; evidence: Evidence }) {
  return (
    <Card
      level={3}
      title={item.kind}
      status={item.mandatory ? <Chip family="red">Mandatory</Chip> : undefined}
      tags={item.tier ? <Chip family="grey">{item.tier}</Chip> : undefined}
      meta={item.seconds > 0 ? `About ${item.seconds} s` : undefined}
    >
      <SourceRef evidence={evidence} subject={itemSubject(item.key)}>
        {item.summary}
      </SourceRef>
    </Card>
  );
}

function ReviewList({ id, title, items, evidence, children }: { id: string; title: string; items: ReviewItem[]; evidence: Evidence; children: string }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {items.length === 0 ? (
        <EmptyState title="Nothing to review">{children}</EmptyState>
      ) : (
        items.map((item) => <ReviewItemCard key={item.key} item={item} evidence={evidence} />)
      )}
    </section>
  );
}

export function RunResultsView({ data, paperId, paperTitle }: { data: RunResultsData } & Pick<RunResultsProps, "paperId" | "paperTitle">) {
  const evidence = runEvidence(data, { id: paperId, title: paperTitle });
  const rows = data.result?.rows ?? [];
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="run-rows" className="flex flex-col gap-3">
        <h2 id="run-rows" className="text-lg font-semibold">
          Extracted rows
        </h2>
        <p>Run {data.run.name}. Select a value to read the quoted evidence behind it.</p>
        {rows.length === 0 ? (
          <EmptyState title="No rows for this paper">The run holds no extracted rows for this paper.</EmptyState>
        ) : (
          rows.map((row) => <Row key={row.key} row={row} evidence={evidence} />)
        )}
      </section>
      <ReviewList id="run-review-set" title="Review set" items={data.paperItems} evidence={evidence}>
        The run's review set holds nothing for this paper.
      </ReviewList>
      <ReviewList id="run-wide-review-set" title="Run-wide review set" items={data.runWideItems} evidence={evidence}>
        The run's rules and vocabularies need no review.
      </ReviewList>
    </div>
  );
}

/** Where the topic's latest run opens in the results view, once the run and its first paper are known. */
export function useRunResultsPaper(topicId: string) {
  return useQuery({
    queryKey: ["run-results-paper", topicId],
    queryFn: () => latestResultsPaper(apiClient, topicId),
  });
}

export function RunResults({ topicId, paperId, paperTitle }: RunResultsProps) {
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ["run-results", topicId, paperId],
    queryFn: () => readRunResults(apiClient, topicId, paperId),
  });
  if (isPending) return <LoadingState label="Loading the run's results" />;
  if (runResultsUnavailable(error))
    return <EmptyState title="Run results are not available yet.">Try again later.</EmptyState>;
  if (isRefusal(error))
    return (
      <ErrorState>
        {refusal(error, {
          unavailable: "Run results are not available yet.",
          fallback: "The run's results could not be loaded.",
          notMember: "Only this topic's members can see its run results.",
        })}
      </ErrorState>
    );
  if (error) return <ErrorState onRetry={() => void refetch()}>The run's results could not be loaded.</ErrorState>;
  if (!data) return <EmptyState title="No run yet">This topic has no run to show.</EmptyState>;
  return <RunResultsView data={data} paperId={paperId} paperTitle={paperTitle} />;
}
