"use client";

import {
  Card,
  CommentThread,
  PageHeader,
  SourceRef,
  StatusChip,
  Timeline,
} from "@metacensus/library-ui";
import { ReviewLayout, type PdfAnchor } from "@metacensus/library-ui/pdf";
import { useMemo, useState } from "react";
import { useRouter } from "@/lib/next-navigation-compat";
import { useRunParam } from "@/features/extraction";
import { useRouterLink } from "@/lib/routerLink";
import type {
  ReviewTaskDetail,
  ReviewTasksDocument,
} from "../data/reviewIndex";
import type { TaskDecision } from "../model/actionBuilders";
import { count, displayValue } from "../model/display";
import { unitHrefWithOrigin, type ReviewOrigin } from "../model/returnContext";
import {
  placeSource,
  questionSubject,
  subjectQuestion,
  useReviewEvidence,
} from "../model/reviewEvidence";
import {
  buildTaskDecisionActions,
  shouldAdvanceAfterDecision,
} from "../model/reviewTaskDecisions";
import {
  combinedState,
  isDecided,
  openQuestions,
  questionDetail,
  taskDecisionHistory,
  taskQuestionMembers,
  taskQuestionStates,
} from "../model/reviewTaskPage";
import {
  nextUndecidedTask,
  type ReviewTask,
  type ReviewTaskRow,
} from "../model/reviewTasks";
import { stateTone, type ReviewSeed } from "../model/rowStatus";
import { kindHeading } from "../model/unitMeta";
import type {
  CorrectedPayload,
  NewReviewComment,
  ReviewAction,
  ReviewComment,
  StoredReviewAction,
} from "../types";
import ActionControls from "./ActionControls";
import ReviewTaskQuestionList, {
  QuestionRowsToggle,
} from "./ReviewTaskQuestionList";
import ReviewValueDetail from "./ReviewValueDetail";
import SourceText from "./SourceText";

type ReviewTaskViewProps = {
  topicId: string;
  runId: string;
  base: string;
  origin: ReviewOrigin | null;
  /** The landing, where the view goes when no task is next. */
  backHref: string;
  /** What the breadcrumb to the landing says. */
  backLabel: string;
  doc: ReviewTasksDocument;
  detail: ReviewTaskDetail;
  task: ReviewTask;
  queue: readonly ReviewTaskRow[];
  includeNonAmbiguous: boolean;
  fieldTypes: ReadonlyMap<string, string | null>;
  actions: StoredReviewAction[];
  actionHistory: StoredReviewAction[];
  /** The static seed baseline, resolved at read time; never stored. */
  reviewSeed?: ReviewSeed | null;
  comments: ReviewComment[];
  reviewerName: string | null;
  bulkUpsertActions: (actions: ReviewAction[]) => Promise<unknown>;
  addComment: (comment: NewReviewComment) => Promise<unknown>;
};

// Mount with `key` = task id, so a new task starts with its undecided questions checked.
const ReviewTaskView = ({
  topicId,
  runId,
  base,
  origin,
  backHref,
  backLabel,
  doc,
  detail,
  task,
  queue,
  includeNonAmbiguous,
  fieldTypes,
  actions,
  actionHistory,
  reviewSeed = null,
  comments,
  reviewerName,
  bulkUpsertActions,
  addComment,
}: ReviewTaskViewProps) => {
  const router = useRouter();
  const runParam = useRunParam();
  const paperId = doc.paper_id;
  const n = detail.questions.length;
  const single = n === 1;
  const states = useMemo(
    () => taskQuestionStates(paperId, detail, actions, reviewSeed),
    [paperId, detail, actions, reviewSeed],
  );
  const questionMembers = useMemo(() => taskQuestionMembers(detail), [detail]);
  const rowEntries = questionMembers.reduce(
    (sum, members) => sum + members.length,
    0,
  );
  const decidedCount = states.filter(isDecided).length;

  const [checked, setChecked] = useState<Set<number>>(
    () => new Set(openQuestions(states)),
  );
  const checkedIdx = [...checked].sort((a, b) => a - b);
  const checkedEntries = checkedIdx.reduce(
    (sum, i) => sum + questionMembers[i].length,
    0,
  );
  const [open, setOpen] = useState(questionSubject(0));
  const [selection, setSelection] = useState<PdfAnchor | null>(null);
  // A selection cites the question open, and only while the same questions are checked.
  const openSubject = (subject: string) => {
    setOpen(subject);
    setSelection(null);
  };
  const check = (next: Set<number>) => {
    setChecked(next);
    setSelection(null);
  };
  const [singleRowsOpen, setSingleRowsOpen] = useState(false);
  const { evidence, paper } = useReviewEvidence(
    topicId,
    runId,
    doc,
    detail,
    task.paperLabel,
  );

  const focus = subjectQuestion(open) ?? 0;
  const focusDetail = questionDetail(doc, detail, focus);
  const focusValue = displayValue(detail.questions[focus].values[0].value);

  const taskState = combinedState(states);

  const oneChecked = checkedIdx.length === 1 ? checkedIdx[0] : null;
  const oneCheckedDetail =
    oneChecked !== null ? questionDetail(doc, detail, oneChecked) : null;

  const history = useMemo(
    () =>
      taskDecisionHistory(actions, actionHistory, detail.id, {
        seed: reviewSeed,
        paperId,
        members: questionMembers.flat(),
      }),
    [actions, actionHistory, detail.id, reviewSeed, paperId, questionMembers],
  );

  // A rejected save throws to the controls, which show it.
  const decide = async (decision: TaskDecision) => {
    const reviewer = reviewerName?.trim();
    const scope: readonly number[] | "all" = single ? "all" : checkedIdx;
    if (!reviewer) return;
    if (scope !== "all" && scope.length === 0) return;
    if (decision.action === "correct" && scope !== "all" && scope.length !== 1)
      return;
    const before = actions;
    await bulkUpsertActions(
      buildTaskDecisionActions(doc, detail, scope, decision, runId, reviewer),
    );
    if (scope !== "all") {
      setChecked((prev) => {
        const next = new Set(prev);
        for (const i of scope) next.delete(i);
        return next;
      });
    }
    if (
      shouldAdvanceAfterDecision(
        paperId,
        detail,
        before,
        decision,
        scope,
        reviewSeed,
      )
    ) {
      const next = nextUndecidedTask(queue, includeNonAmbiguous, detail.id);
      router.push(
        next ? unitHrefWithOrigin(base, next.task.id, origin, runParam) : backHref,
      );
    }
  };

  const taskComments = comments.filter(
    (comment) => comment.unit_id === detail.id,
  );
  const backLink = useRouterLink()(backHref);
  const commenter = reviewerName?.trim() || null;

  const thread = {
    about: "Discussion on this task",
    level: 2 as const,
    defaultOpen: true,
    comments: taskComments.map((comment) => ({
      id: String(comment.id),
      author: { kind: "person" as const, name: comment.author },
      at: comment.created_at,
      body: comment.text,
    })),
  };

  const work = (
    <div className="flex flex-col gap-4">
      {!single && (
        <ReviewTaskQuestionList
          doc={doc}
          task={detail}
          states={states}
          checked={checked}
          onCheckedChange={check}
          focus={focus}
          onFocus={(i) => openSubject(questionSubject(i))}
        />
      )}

      <Card
        as="section"
        level={2}
        title={
          n === 1
            ? "Question"
            : `Question ${(focus + 1).toLocaleString("en-US")} of ${n.toLocaleString("en-US")}`
        }
      >
        <p
          data-testid="task-focus-question"
          className="font-bold [overflow-wrap:anywhere]"
        >
          {`Should ${detail.questions[focus].field} = `}
          <SourceRef evidence={evidence} subject={questionSubject(focus)}>
            {focusValue}
          </SourceRef>
          ?
        </p>
      </Card>

      {focusDetail && (
        <ReviewValueDetail
          evidence={evidence}
          subject={questionSubject(focus)}
          value={focusValue}
          derivation={focusDetail.derivation}
          reasoning={focusDetail.reasoning}
        />
      )}

      <Card
        as="section"
        level={2}
        title={
          single
            ? "Your decision on this value"
            : "Your decision on the checked questions"
        }
      >
        <div data-testid="task-decision" className="flex flex-col gap-4">
          {!single && (
            <p data-testid="task-decision-scope">
              Applies to the{" "}
              {count(
                checkedIdx.length,
                "checked question",
                "checked questions",
              )}
              {checkedIdx.length > 0 &&
                ` (${count(checkedEntries, "row entry", "row entries")})`}
              . {(n - decidedCount).toLocaleString("en-US")} of{" "}
              {n.toLocaleString("en-US")} still open; unchecked questions stay
              open.
            </p>
          )}
          <ActionControls
            state={taskState}
            reviewerName={reviewerName}
            selectedCount={single ? undefined : checkedIdx.length}
            fieldType={
              single
                ? (fieldTypes.get(detail.questions[0].field) ?? null)
                : oneChecked !== null
                  ? (fieldTypes.get(detail.questions[oneChecked].field) ?? null)
                  : null
            }
            originalValue={
              (single ? focusDetail : oneCheckedDetail)?.value ?? null
            }
            selection={selection}
            onApprove={() => decide({ action: "approve" })}
            onCorrect={async (corrected: CorrectedPayload) => {
              await decide({ action: "correct", corrected });
              setSelection(null);
            }}
            onFlag={(reason) => decide({ action: "flag", reason })}
          />
        </div>
      </Card>

      {history.length > 0 && (
        <Card
          as="section"
          level={2}
          title={`Decision history (${history.length})`}
        >
          <div data-testid="task-history">
            <Timeline
              label="Decision history"
              order="newest"
              events={history.map((entry) => ({
                id: `${entry.action}|${entry.reviewedAt}|${entry.reviewedBy}`,
                at: entry.reviewedAt,
                actor: { kind: "person", name: entry.reviewedBy },
                act: `${entry.action.replace(/_/g, " ")} · ${count(entry.rowEntries, "row entry", "row entries")}`,
              }))}
            />
          </div>
        </Card>
      )}

      {commenter ? (
        <CommentThread
          {...thread}
          me={{ kind: "person", name: commenter }}
          onReply={async (text) => {
            await addComment({
              run_id: runId,
              paper_id: paperId,
              row_index: null,
              field: null,
              unit_id: detail.id,
              author: commenter,
              text,
            });
          }}
        />
      ) : (
        <>
          <CommentThread {...thread} />
          <p className="text-sm">
            Decisions and comments need a signed-in member's name.
          </p>
        </>
      )}
    </div>
  );

  return (
    <div data-testid="review-task" className="my-6 flex min-w-0 flex-col gap-6">
      <div data-testid="task-header" className="flex flex-col gap-3">
        <PageHeader
          title={
            <span data-testid="task-header-title">
              {task.paperLabel} · {detail.title}
            </span>
          }
          breadcrumb={[
            {
              href: backLink.href,
              label: backLabel,
              linkProps: backLink.linkProps,
            },
          ]}
          status={
            <span data-testid="task-header-count">
              <StatusChip tone={stateTone(taskState)}>
                {`${decidedCount.toLocaleString("en-US")}/${n.toLocaleString("en-US")} ${
                  n === 1 ? "question" : "questions"
                } decided`}
              </StatusChip>
            </span>
          }
          description={
            <>
              <span data-testid="task-header-kind" className="block font-bold">
                {kindHeading(detail.kind)}
              </span>
              {detail.source_line && (
                <span
                  data-testid="task-header-source"
                  className="block [overflow-wrap:anywhere]"
                >
                  {detail.source_line}
                </span>
              )}
              <span
                data-testid="task-header-questions"
                className="block [overflow-wrap:anywhere]"
              >
                {single
                  ? `1 question${
                      rowEntries > 1
                        ? ` · it applies to ${rowEntries.toLocaleString("en-US")} rows; the decision covers every one.`
                        : "."
                    }`
                  : `${count(n, "question", "questions")}${
                      detail.citations.length > 1
                        ? `, all citing the same ${detail.citations.length.toLocaleString("en-US")} quotes`
                        : ""
                    } (${count(rowEntries, "row entry", "row entries")}) · a decision covers the questions you check; the rest stay open.`}
              </span>
            </>
          }
        />
        {single && detail.questions[0].spans && (
          <div data-testid="task-single-rows">
            <QuestionRowsToggle
              doc={doc}
              task={detail}
              questionIndex={0}
              open={singleRowsOpen}
              onToggle={() => setSingleRowsOpen((open) => !open)}
              bounded
            />
          </div>
        )}
      </div>

      <ReviewLayout
        evidence={evidence}
        label="Review work"
        storageKey="review-task"
        className="h-[80vh] min-h-[32rem]"
        open={open}
        onOpenChange={openSubject}
        onSelect={setSelection}
        noPaperLabel={
          paper === "loading"
            ? "Loading the paper"
            : paper === "failed"
              ? "The paper could not be loaded"
              : "This snapshot holds no PDF for this paper"
        }
        asideLabel="Source text"
        aside={(landing) => (
          <SourceText source={placeSource(doc, landing?.place)} />
        )}
      >
        {work}
      </ReviewLayout>
    </div>
  );
};

export default ReviewTaskView;
