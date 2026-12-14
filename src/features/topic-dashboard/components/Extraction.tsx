import { REVIEW_TASK_KINDS } from "@/features/reviewer-workspace/data/reviewIndex";
import {
  heatCellTone,
  type ExtractionSummary,
  type HeatCellTone,
  type Progress,
} from "@/features/reviewer-workspace/model/extractionSummary";
import { REVIEW_TASK_KIND_HEADINGS } from "@/features/reviewer-workspace/model/unitMeta";
import { useRouterLink } from "@/lib/routerLink";
import { cn } from "@/lib/utils";
import { Button, Card, DescriptionList, EmptyState, ErrorState, LoadingState } from "@metacensus/library-ui";
import type { Extraction as ExtractionRead } from "../data/reads";

// Local until library-ui has a heatmap.
const TONE_CLASSES: Record<HeatCellTone, string> = {
  none: "bg-white",
  open: "bg-gray-200",
  started: "bg-emerald-200",
  most: "bg-emerald-400",
  done: "bg-emerald-600",
};

const TONE_LEGEND: [HeatCellTone, string][] = [
  ["open", "Not started"],
  ["started", "Under way"],
  ["most", "Mostly done"],
  ["done", "Adjudicated"],
];

const fmt = (n: number | null) => (n === null ? "—" : n.toLocaleString("en-US"));
const cellTitle = (label: string, kind: string, p: Progress) =>
  p.total === 0
    ? `${label} · ${kind}: nothing to review`
    : `${label} · ${kind}: ${p.made} of ${p.total} review tasks decided`;

export const ExtractionHeatmap = ({ summary }: { summary: ExtractionSummary }) => (
  <div className="flex flex-col gap-2">
    <div
      role="img"
      aria-label={`Adjudication progress: ${summary.papersAdjudicated} of ${summary.paperCount} papers fully adjudicated`}
      className="grid gap-y-1"
      style={{ gridTemplateColumns: "4.5rem 1fr" }}
    >
      {REVIEW_TASK_KINDS.map((kind) => (
        <div key={kind} className="contents">
          <span className="self-center text-[11px] font-semibold text-muted-foreground">
            {REVIEW_TASK_KIND_HEADINGS[kind]}
          </span>
          <div
            className="grid gap-px rounded-sm bg-gray-100 p-px"
            style={{
              gridTemplateColumns: `repeat(${Math.max(summary.heatmap.length, 1)}, minmax(0, 1fr))`,
            }}
          >
            {summary.heatmap.map((paper) => (
              <div
                key={paper.paperId}
                title={cellTitle(paper.label, REVIEW_TASK_KIND_HEADINGS[kind], paper.byKind[kind])}
                className={cn("h-4", TONE_CLASSES[heatCellTone(paper.byKind[kind])])}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
      <span>Each column is one paper.</span>
      {TONE_LEGEND.map(([tone, label]) => (
        <span key={tone} className="inline-flex items-center gap-1">
          <span className={cn("h-2.5 w-2.5 rounded-sm", TONE_CLASSES[tone])} />
          {label}
        </span>
      ))}
    </div>
  </div>
);

const body = ({ runId, summary, isPending, isError, refetch }: ExtractionRead) => {
  if (!runId) return <EmptyState>No extraction yet. Once the papers are extracted, their progress appears here.</EmptyState>;
  if (isPending) return <LoadingState label="Loading the extraction" />;
  if (isError || !summary)
    return <ErrorState onRetry={() => void refetch()}>Could not load the extraction for this topic.</ErrorState>;
  return (
    <div className="flex flex-col gap-5">
      <DescriptionList
        items={[
          { label: "Papers extracted", value: fmt(summary.paperCount) },
          { label: "Data rows", value: fmt(summary.rowCount) },
          { label: "Identity columns", value: fmt(summary.identityColumnCount) },
        ]}
      />
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold">Adjudication progress</h3>
          <span className="text-xs tabular-nums text-muted-foreground">
            {summary.papersAdjudicated} of {summary.paperCount} papers · {fmt(summary.tasks.made)} of{" "}
            {fmt(summary.tasks.total)} tasks
          </span>
        </div>
        <ExtractionHeatmap summary={summary} />
      </div>
    </div>
  );
};

/** The topic's extraction run: its size, and how far adjudication has come. */
const Extraction = ({ topicId, extraction }: { topicId: string; extraction: ExtractionRead }) => {
  const routerLink = useRouterLink();
  const base = `/topics/${topicId}/topic-review`;
  const review = routerLink(base);
  const explore = routerLink(`${base}/data`);

  return (
    <Card
      title="Paper extraction"
      level={2}
      actions={
        extraction.runId && (
          <>
            <Button variant="secondary" href={review.href} {...review.linkProps}>
              Review
            </Button>
            <Button variant="text" href={explore.href} {...explore.linkProps}>
              Explore
            </Button>
          </>
        )
      }
    >
      {body(extraction)}
    </Card>
  );
};

export default Extraction;
