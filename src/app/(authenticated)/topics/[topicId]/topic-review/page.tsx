"use client";

import { useMemo, useState } from "react";
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  Notice,
  PageHeader,
} from "@metacensus/library-ui";
import { useRouterLink } from "@/lib/routerLink";
import ReviewDecidedHistory from "@/features/reviewer-workspace/components/ReviewDecidedHistory";
import ReviewKindSection from "@/features/reviewer-workspace/components/ReviewKindSection";
import NoExtraction from "@/features/reviewer-workspace/components/NoExtraction";
import ReviewLandingFilters from "@/features/reviewer-workspace/components/ReviewLandingFilters";
import ReviewProgressHeader from "@/features/reviewer-workspace/components/ReviewProgressHeader";
import ReviewSubNav from "@/features/reviewer-workspace/components/ReviewSubNav";
import { useSearchParams } from "@/lib/next-navigation-compat";
import {
  parseReviewOrigin,
  unitHrefWithOrigin,
  withRun,
} from "@/features/reviewer-workspace/model/returnContext";
import ReviewStorageNotice from "@/features/reviewer-workspace/components/ReviewStorageNotice";
import ReviewWorkspaceMenu from "@/features/reviewer-workspace/components/ReviewWorkspaceMenu";
import {
  readReviewExpansion,
  writeReviewExpansion,
  type ReviewExpansion,
} from "@/features/reviewer-workspace/model/reviewSession";
import {
  buildReviewLanding,
  decidedTaskHistory,
  resolveReviewScope,
  REVIEW_LANDING_ALL,
  REVIEW_TASK_DEFAULT_FILTERS,
  type ReviewTaskRow,
} from "@/features/reviewer-workspace/model/reviewTasks";
import type { ReviewTaskKind } from "@/features/reviewer-workspace/data/reviewIndex";
import { useRunParam, useSelectedRun } from "@/features/extraction";
import { useReviewIndex } from "@/features/reviewer-workspace/hooks/useReviewIndex";
import { useReviewState } from "@/features/reviewer-workspace/hooks/useReviewState";
import {
  useReviewSessionFlag,
  useSessionValue,
} from "@/features/reviewer-workspace/hooks/useSessionValue";
import { useWorkingSet } from "@/features/reviewer-workspace/hooks/useWorkingSet";

interface Props {
  params: { topicId: string };
}

const TopicReview = ({ params }: Props) => {
  const { topicId } = params;
  const base = `/topics/${topicId}/topic-review`;
  const routerLink = useRouterLink();
  const searchParams = useSearchParams();
  const origin = parseReviewOrigin(searchParams.get("from"), searchParams);
  const [filters, setFilters] = useState(REVIEW_TASK_DEFAULT_FILTERS);
  const [workingSetChosen, setWorkingSetChosen] = useReviewSessionFlag("useWorkingSet");
  const [includeNonAmbiguous, setIncludeNonAmbiguous] =
    useReviewSessionFlag("includeNonAmbiguous");
  const [showCandidates, setShowCandidates] = useReviewSessionFlag("showCandidates");
  const [expansion, setExpansionValue] = useSessionValue(
    readReviewExpansion,
    writeReviewExpansion
  );
  const setExpansion = (
    part: keyof ReviewExpansion,
    kind: ReviewTaskKind,
    open: boolean
  ) => setExpansionValue({ ...expansion, [part]: { ...expansion[part], [kind]: open } });

  const runParam = useRunParam();
  const run = useSelectedRun(topicId);
  const runId = run.data?.id ?? null;
  const { query: indexQuery, index, tasks } = useReviewIndex(topicId, runId);
  const workingSet = useWorkingSet(topicId, runId);
  // With no API serving the working set, Review covers every paper of the run.
  const workingSetOn = workingSetChosen && !workingSet.unserved;
  const {
    actions,
    actionHistory,
    comments,
    reviewerName,
    storageMode,
    reviewSeed,
    reviewSeedPending,
    resetReviewState,
  } = useReviewState(topicId, runId);

  const workingSetReady = !workingSetOn || workingSet.status === "ready";
  const scope = useMemo(
    () =>
      index && workingSetReady
        ? resolveReviewScope(index, workingSetOn, workingSetOn ? workingSet.active : null)
        : null,
    [index, workingSetReady, workingSetOn, workingSet.active]
  );
  // A chosen paper that leaves the scope (the working set toggled) reads as
  // all papers until it is back in scope.
  const shownFilters = useMemo(
    () =>
      scope &&
      filters.paperId !== REVIEW_LANDING_ALL &&
      !scope.paperIds.includes(filters.paperId)
        ? { ...filters, paperId: REVIEW_LANDING_ALL }
        : filters,
    [scope, filters]
  );
  const landing = useMemo(
    () =>
      tasks && scope && !reviewSeedPending
        ? buildReviewLanding({
            tasks,
            scope,
            actions,
            filters: shownFilters,
            includeNonAmbiguous,
            showCandidates,
            seed: reviewSeed,
          })
        : null,
    [tasks, scope, reviewSeedPending, actions, shownFilters, includeNonAmbiguous, showCandidates, reviewSeed]
  );

  const loading =
    runId !== null &&
    (indexQuery.isPending || reviewSeedPending || (workingSetOn && workingSet.status === "loading"));
  const workingSetFailed =
    !indexQuery.isError && workingSetOn && workingSet.status === "error";
  const emptyWorkingSet = landing?.scope.emptyWorkingSet ?? false;
  const listedCount =
    landing?.sections.reduce((n, s) => n + s.ambiguous.length + s.confident.length, 0) ?? 0;
  const taskHref = (row: ReviewTaskRow) => unitHrefWithOrigin(base, row.task.id, origin, runParam);
  const decided = useMemo(
    () => (landing ? decidedTaskHistory(landing.rows, actions, reviewSeed) : []),
    [landing, actions, reviewSeed]
  );

  const filterBar = (
    <ReviewLandingFilters
      filters={shownFilters}
      paperOptions={landing?.paperOptions ?? []}
      visibleCount={listedCount}
      totalCount={landing?.rows.length ?? 0}
      onChange={setFilters}
      useWorkingSet={workingSet.unserved ? null : workingSetOn}
      onUseWorkingSet={setWorkingSetChosen}
      showCandidates={showCandidates}
      onShowCandidates={setShowCandidates}
    />
  );

  const startNext = landing?.next ? routerLink(taskHref(landing.next)) : null;
  const dataTable = routerLink(withRun(`${base}/data?mode=table`, runParam));

  return (
    <div>
      <ReviewSubNav topicId={topicId} dataMode={origin?.mode ?? null} />
      <ReviewStorageNotice mode={storageMode} />

      <PageHeader
        title="Extraction review"
        description={
          runId && (
          <>
            High-leverage extraction decisions, ordered by their impact on the
            evidence base.
            {reviewerName && (
              <>
                {" "}
                Reviewing as <strong>{reviewerName}</strong>.
              </>
            )}
          </>
          )
        }
        actions={
          <>
            {startNext && (
              <Button variant="primary" {...startNext.linkProps} href={startNext.href}>
                Start next task
              </Button>
            )}
            {runId && (
              <ReviewWorkspaceMenu
                runId={runId}
                reviewerName={reviewerName}
                actions={actions}
                actionHistory={actionHistory}
                comments={comments}
                onReset={resetReviewState}
              />
            )}
          </>
        }
      />

      {run.isPending && <LoadingState className="mt-6" label="Loading the run" />}
      {!run.isPending && !runId && <NoExtraction topicId={topicId} />}

      {loading && <LoadingState className="mt-6" label="Loading the review" />}

      {indexQuery.isError && (
        <ErrorState className="mt-6">
          No extraction run is available to review for this topic yet. Run an
          extraction first, then return here to review it.
        </ErrorState>
      )}

      {workingSetFailed && (
        <div className="mt-6 flex flex-col gap-4">
          {filterBar}
          <ErrorState>
            The working set could not be loaded, so no tasks are shown. Try
            again later, or turn off “Use working set” to review all papers.
          </ErrorState>
        </div>
      )}

      {landing && emptyWorkingSet && (
        <div className="mt-6 flex flex-col gap-4">
          {filterBar}
          <Notice tone="info">
            The working set is empty. Add papers in{" "}
            <a {...dataTable.linkProps} href={dataTable.href}>
              Data → Table
            </a>
            .
          </Notice>
        </div>
      )}

      {landing && !emptyWorkingSet && (
        <div className="mt-6 flex flex-col gap-4">
          <ReviewProgressHeader
            panel={landing.panel}
            onIncludeNonAmbiguous={setIncludeNonAmbiguous}
          />

          {filterBar}

          {!landing.next && landing.panel.allDecided && (
            <Notice tone="success">
              {includeNonAmbiguous
                ? "All review tasks decided."
                : "All ambiguous review tasks decided."}
            </Notice>
          )}

          {listedCount === 0 && (
            <EmptyState>No tasks match these filters.</EmptyState>
          )}

          {landing.sections.map((section) => (
            <ReviewKindSection
              key={section.kind}
              section={section}
              taskHref={taskHref}
              open={expansion.sections[section.kind] ?? false}
              onOpen={(open) => setExpansion("sections", section.kind, open)}
              confidentOpen={expansion.confident[section.kind] ?? false}
              onConfidentOpen={(open) => setExpansion("confident", section.kind, open)}
            />
          ))}

          <p data-testid="landing-hint" className="text-xs text-muted-foreground">
            Select a task above to open it. When every question of a task is
            decided, the view advances to the next undecided task.
          </p>

          <ReviewDecidedHistory entries={decided} taskHref={taskHref} />
        </div>
      )}
    </div>
  );
};

export default TopicReview;
