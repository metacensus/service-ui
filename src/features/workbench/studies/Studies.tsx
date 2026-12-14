import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AnalysisNotPoolable_Reason,
  type AnalysisComparability_Exclusion,
  type AnalysisConfirmation,
  type AnalysisInclusion,
  type AnalysisSelection,
  type AnalysisSpec,
  type Result,
  type Run,
} from "@metacensus/library-api";
import { Button, Chip, Notice, StatusChip, type DataTableColumn } from "@metacensus/library-ui";
import { useSelf } from "@/hooks/useGetUserId";
import { RESULT_FIELDS } from "@/features/reviewer-workspace/model/drilldown/fieldMap";
import { apiClient } from "@/lib/apiClient";
import type { Marks } from "../proposals/model";
import { Section, type SectionProps, type SourceSlot } from "../shell/section";
import { specQuery } from "../spec/useSpec";
import { filtersOf, keeps } from "../your-data/model";
import { useRunData } from "../your-data/useRunData";
import { CONFIRM_STALE_NOTICE, confirmRevision } from "./confirm";
import { ExpandableTable } from "./ExpandableTable";
import {
  DROP_REASONS,
  agentChoices,
  estimateText,
  leaveOut,
  nText,
  obtained,
  printedCell,
  putBack,
  reportedOrDerived,
  standing,
  studyRows,
  touches,
  type StudyRow,
} from "./model";
import { useStudyData } from "./useStudyData";

const NOT_POOLABLE: Record<AnalysisNotPoolable_Reason, string> = {
  [AnalysisNotPoolable_Reason.Unspecified]: "not poolable",
  [AnalysisNotPoolable_Reason.FewerThanTwoStudies]: "fewer than two studies",
  [AnalysisNotPoolable_Reason.MixedAdjustment]: "adjusted and unadjusted ratios are mixed",
  [AnalysisNotPoolable_Reason.OverlapUnresolved]: "both papers of an overlap remain",
  [AnalysisNotPoolable_Reason.UnmappedVariants]: "a variant spelling is unmapped",
  [AnalysisNotPoolable_Reason.Declined]: "the agent declined",
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The 8px agent dot: an agent's choice, or a proposal that touches the study. */
const AgentDot = ({ label = "Agent's choice" }: { label?: string }) => (
  <span
    role="img"
    aria-label={label}
    className="mt-1.5 inline-block size-2 shrink-0 rounded-full"
    style={{ background: "var(--wb-agent)" }}
  />
);

export type StudiesViewProps = {
  inclusion: AnalysisInclusion;
  notPoolable: AnalysisNotPoolable_Reason[];
  confirmation: AnalysisConfirmation | undefined;
  rows: StudyRow[];
  /** Every agent choice inside the list: study rows, overlaps and variants. */
  choices: number;
  name: (paperId: string) => string;
  run: Run | undefined;
  results: ReadonlyMap<string, Result>;
  source?: SourceSlot;
  /** At rest, the studies the live proposal touches and those an Apply just wrote. */
  marks?: Marks;
  /** The list is folded to one line of names. */
  folded: boolean;
  onReopen: () => void;
  onLeaveOut: (paperId: string) => void;
  onPutBack: (paperId: string) => void;
  onConfirm: () => void;
  /** A write or a confirmation is in flight, or a proposal is previewed. */
  busy: boolean;
  message?: { tone: "alert" | "info"; text: string };
  /** Beneath the list, where the member goes on once the studies are confirmed. */
  footer?: ReactNode;
  defaultExpanded?: string[];
};

/** A study's candidate rows: the one standing for it, and each not used with its reason. */
const Band = ({ row, view }: { row: StudyRow; view: StudiesViewProps }) => {
  const result = view.results.get(row.paperId);
  if (row.candidates.length === 0) return <p className="text-sm">No row of this paper is in the selection.</p>;
  return (
    <ul className="flex flex-col gap-3 text-sm">
      {row.candidates.map((candidate) => (
        <li key={candidate.rowId} className="flex flex-col gap-1">
          <p className="font-medium">
            {candidate.used
              ? "Used"
              : candidate.reason
                ? `Not used: ${DROP_REASONS[candidate.reason]}`
                : "Not used"}
            <span className="font-normal text-(--mc-ink-secondary)"> · row {candidate.rowId}</span>
          </p>
          {candidate.row ? (
            <dl className="grid grid-cols-[max-content_1fr] gap-x-3 gap-y-0.5">
              {candidate.row.cells.map((cell) => {
                const how = obtained(view.run, cell.field, result?.schemaVersion);
                const quotes = cell.evidenceKeys.flatMap((key) => result?.evidence.find((e) => e.key === key) ?? []);
                return (
                  <div key={cell.field} className="contents">
                    <dt className="text-(--mc-ink-secondary)">{cell.field.replaceAll("_", " ")}</dt>
                    <dd>
                      {printedCell(cell)}
                      {how && <span className="text-(--mc-ink-secondary)"> · {how}</span>}
                      {quotes.map((quote) => {
                        const text = (
                          <q className="block text-(--mc-ink-secondary)">
                            {quote.text}
                            {quote.ref || quote.at ? ` (${[quote.ref, quote.at].filter(Boolean).join(", ")})` : ""}
                          </q>
                        );
                        return (
                          <span key={quote.key}>
                            {view.source ? view.source({ reference: `${candidate.rowId}/${cell.field}`, children: text }) : text}
                          </span>
                        );
                      })}
                    </dd>
                  </div>
                );
              })}
            </dl>
          ) : (
            <p className="text-(--mc-ink-secondary)">Its cells are not read yet.</p>
          )}
        </li>
      ))}
    </ul>
  );
};

/** A study's number, drawn through the source slot as the cell of its standing row that `field` names. */
const sourced = (view: StudiesViewProps, row: StudyRow, field: string, text: string) => {
  const key = standing(row)?.key;
  return view.source && key && text !== "—" ? view.source({ reference: `${key}/${field}`, children: text }) : text;
};

/** The list and its confirmation, from what has been read. */
export function StudiesView(view: StudiesViewProps) {
  const { inclusion, rows, name, confirmation, folded, choices } = view;
  const poolable = view.notPoolable.length === 0;
  const used = rows.filter((row) => row.state === "used");

  const columns: DataTableColumn<StudyRow>[] = [
    {
      key: "study",
      header: "Study",
      value: (row) => name(row.paperId),
      render: (row) => (
        <span
          className="flex flex-col gap-0.5"
          data-proposed={row.proposed ? "" : undefined}
          data-applied={touches(view.marks?.applied, row.paperId) ? "" : undefined}
        >
          <span className="flex items-start gap-2 font-medium">
            {row.agent && <AgentDot />}
            {name(row.paperId)}
            {!row.proposed && touches(view.marks?.pending, row.paperId) && <AgentDot label="A proposal is pending" />}
          </span>
          {row.agent && row.state === "used" && row.why && <span className="text-sm font-normal text-(--mc-ink-secondary)">{row.why}</span>}
          {row.proposed && (
            <Chip family="purple" className="w-fit">
              {row.proposed}
            </Chip>
          )}
          {row.was && <span className="text-xs">was {row.was}</span>}
        </span>
      ),
    },
    {
      key: "estimate",
      header: "Estimate (interval)",
      value: (row) => estimateText(standing(row)),
      render: (row) => sourced(view, row, RESULT_FIELDS.estimate, estimateText(standing(row))),
    },
    { key: "n", header: "n", value: (row) => nText(standing(row)), render: (row) => sourced(view, row, RESULT_FIELDS.total, nText(standing(row))) },
    {
      key: "value",
      header: "Value",
      value: (row) => reportedOrDerived(view.run, standing(row), view.results.get(row.paperId)?.schemaVersion) ?? "—",
    },
    {
      key: "state",
      header: "State",
      value: (row) => row.state,
      render: (row) =>
        row.state === "used" ? (
          <StatusChip tone="positive">Used</StatusChip>
        ) : (
          <span className="flex flex-col gap-0.5">
            <StatusChip tone="neutral">{row.state === "left out" ? "Left out" : "Not used"}</StatusChip>
            {row.reason && <span className="text-sm">{row.reason}</span>}
          </span>
        ),
    },
  ];

  return (
    <Section title="Studies">
      <p className="flex flex-wrap items-center gap-3 text-sm">
        <span>
          <strong>{plural(inclusion.studies, "study", "studies")}</strong> found, from{" "}
          {plural(inclusion.candidates, "candidate row", "candidate rows")} in {plural(inclusion.papers, "paper", "papers")}
        </span>
        <StatusChip tone={poolable ? "positive" : "caution"}>
          {poolable ? "Can be pooled" : `Cannot be pooled: ${view.notPoolable.map((reason) => NOT_POOLABLE[reason]).join("; ")}`}
        </StatusChip>
        {confirmation ? (
          <span className="font-medium" style={{ color: "var(--wb-confirmed)" }}>
            confirmed · rev {confirmation.revision}
          </span>
        ) : (
          <Chip family="grey">Not confirmed</Chip>
        )}
      </p>
      {view.message && <Notice tone={view.message.tone}>{view.message.text}</Notice>}
      {folded ? (
        <p className="flex flex-wrap items-center gap-3 text-sm">
          <span>{used.map((row) => name(row.paperId)).join(", ")}</span>
          {rows.some((row) => touches(view.marks?.pending, row.paperId)) && <AgentDot label="A proposal is pending" />}
          <Button variant="text" size="compact" onClick={view.onReopen}>
            Show studies
          </Button>
        </p>
      ) : (
        <>
          <ExpandableTable
            label="Studies"
            rows={rows}
            columns={columns}
            rowKey={(row) => row.paperId}
            rowLabel={(row) => name(row.paperId)}
            detail={(row) => <Band row={row} view={view} />}
            defaultExpanded={view.defaultExpanded}
            empty="No study is in the selection."
            action={(row) =>
              row.state === "used" ? (
                <Button
                  variant="secondary"
                  size="compact"
                  disabled={view.busy}
                  aria-label={`Leave out ${name(row.paperId)}`}
                  onClick={() => view.onLeaveOut(row.paperId)}
                >
                  Leave out
                </Button>
              ) : row.state === "left out" ? (
                <Button
                  variant="secondary"
                  size="compact"
                  disabled={view.busy}
                  aria-label={`Put back ${name(row.paperId)}`}
                  onClick={() => view.onPutBack(row.paperId)}
                >
                  Put back
                </Button>
              ) : null
            }
          />
          {!confirmation && (
            <div className="flex flex-col items-start gap-2 border-t border-(--mc-hairline) pt-4">
              <Button disabled={view.busy || inclusion.studies === 0} onClick={view.onConfirm}>
                Confirm {plural(inclusion.studies, "study", "studies")} as inputs
              </Button>
              <p className="text-sm">
                You agree these rows stand for each study. {plural(choices, "agent choice", "agent choices")} inside.
              </p>
            </div>
          )}
        </>
      )}
      {view.footer}
    </Section>
  );
}

/** The section's props, and what its foot hands on once the studies are confirmed. */
export type StudiesProps = SectionProps & {
  footer?: (confirmation: AnalysisConfirmation | undefined) => ReactNode;
};

const Unsaved = () => (
  <Section title="Studies">
    <p className="text-sm">The studies show once the selection is saved.</p>
  </Section>
);

/** A saved revision the server has not counted: the studies its filters keep
 *  in the run's rows as read here, and the confirmation when they keep any. */
const Uncounted = ({
  topicId,
  selection,
  includeDerived,
  confirmation,
  busy,
  message,
  onConfirm,
  footer,
}: {
  topicId: string;
  selection: AnalysisSelection | undefined;
  includeDerived: boolean;
  confirmation: AnalysisConfirmation | undefined;
  busy: boolean;
  message: StudiesViewProps["message"];
  onConfirm: () => void;
  footer: ReactNode;
}) => {
  const { data, error } = useRunData(topicId, selection);
  const counts = data && keeps(data, filtersOf(selection), includeDerived);
  return (
    <Section title="Studies">
      {!counts ? (
        <p className="text-sm">{error ? "The run's rows could not be read, so the studies are not counted." : "Counting the studies these filters keep."}</p>
      ) : counts.studies === 0 ? (
        <p className="text-sm">No study matches these filters. Change them under Your data to keep some.</p>
      ) : (
        <>
          <p className="text-sm">
            <strong>{plural(counts.studies, "study", "studies")}</strong> match these filters, from {plural(counts.rows, "row", "rows")}.{" "}
            {confirmation ? (
              <span className="font-medium" style={{ color: "var(--wb-confirmed)" }}>
                confirmed · rev {confirmation.revision}
              </span>
            ) : (
              <Chip family="grey">Not confirmed</Chip>
            )}
          </p>
          {message && <Notice tone={message.tone}>{message.text}</Notice>}
          {!confirmation && (
            <div className="flex flex-col items-start gap-2 border-t border-(--mc-hairline) pt-4">
              <Button disabled={busy} onClick={onConfirm}>
                Confirm {plural(counts.studies, "study", "studies")} as inputs
              </Button>
              <p className="text-sm">You agree these rows are the run's inputs; the run picks one row per study.</p>
            </div>
          )}
        </>
      )}
      {footer}
    </Section>
  );
};

const Saved = ({ latest, view, spec, proposed, marks, source, footer }: StudiesProps & { latest: AnalysisSpec }) => {
  const queryClient = useQueryClient();
  const self = useSelf();
  const [reopened, setReopened] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<StudiesViewProps["message"]>();

  const inclusion = latest.preview?.inclusion;
  const known = { comparability: latest.comparability, inclusion };
  const ids = studyRows(view.content.comparability, known, new Map(), proposed).map((row) => row.paperId);
  const data = useStudyData(latest.topicId, view.content.selection?.runId, ids, latest.selection?.schemaVersion);

  const rows = studyRows(view.content.comparability, known, data.results, proposed);
  const confirmation = latest.confirmation;
  const exclusions = latest.comparability?.exclusions ?? [];
  const write = (next: AnalysisComparability_Exclusion[]) => {
    setMessage(undefined);
    void spec.write({ comparability: { exclusions: next } });
  };

  const confirm = async () => {
    setConfirming(true);
    setMessage(undefined);
    const key = specQuery(latest.topicId, latest.id).queryKey;
    try {
      const outcome = await confirmRevision(apiClient.unsigned, latest);
      if (outcome.kind === "confirmed") {
        setReopened(false);
        queryClient.setQueryData(key, { ...latest, confirmation: outcome.confirmation });
      } else {
        queryClient.setQueryData(key, outcome.latest);
        setMessage({ tone: "info", text: CONFIRM_STALE_NOTICE });
      }
    } catch {
      setMessage({ tone: "alert", text: "The studies could not be confirmed. Try again." });
    } finally {
      setConfirming(false);
    }
  };

  const busy = spec.saving || confirming || proposed !== undefined || !self.data;
  if (!inclusion)
    return (
      <Uncounted
        topicId={latest.topicId}
        selection={view.content.selection}
        includeDerived={view.content.selection?.includeDerived ?? false}
        confirmation={confirmation}
        busy={busy}
        message={message}
        onConfirm={() => void confirm()}
        footer={footer?.(confirmation)}
      />
    );

  return (
    <StudiesView
      inclusion={inclusion}
      notPoolable={latest.preview?.notPoolable ?? []}
      confirmation={confirmation}
      rows={rows}
      choices={agentChoices(rows, view.content.comparability)}
      name={data.name}
      run={data.run}
      results={data.results}
      source={source}
      marks={marks}
      folded={Boolean(confirmation) && !reopened}
      onReopen={() => setReopened(true)}
      onLeaveOut={(paperId) => self.data && write(leaveOut(exclusions, paperId, self.data.id))}
      onPutBack={(paperId) => write(putBack(exclusions, paperId))}
      onConfirm={() => void confirm()}
      busy={busy}
      message={message}
      footer={footer?.(confirmation)}
    />
  );
};

/** One list of studies that is also the confirmation: each study with its
 *  estimate, expanding to the data drawn from it, and at its foot the member's
 *  confirmation of the revision as the run's inputs. A study a proposal
 *  changes shows the proposed state, and what it was; at rest, `marks` dots
 *  what the live proposal touches and flashes what an Apply wrote. */
const Studies = (props: StudiesProps) => {
  const latest = props.spec.latest;
  return latest ? <Saved {...props} latest={latest} /> : <Unsaved />;
};

export default Studies;
