import {
  AnalysisDrop_Reason,
  AnalysisSpec_Change_Kind,
  AnalysisSpec_Part,
  Provenance_Act,
  Value_Kind,
  type AnalysisComparability,
  type AnalysisComparability_Exclusion,
  type AnalysisDrop,
  type AnalysisInclusion,
  type Provenance,
  type Result,
  type ResultCell,
  type ResultRow,
  type Run,
  type Value,
} from "@metacensus/library-api";
import { changeOf, type Proposed } from "../shell/section";

/** The fields a study's numbers are read from. The contract does not name a
 *  run's fields, so a row's estimate, interval, n, log ratio and standard error
 *  are the cells of these names, the first present; a row holding none shows
 *  a dash, and its expansion lists every cell it does hold. */
export const FIELD_NAMES = {
  estimate: ["estimate", "estimate_derived", "effect", "odds_ratio", "risk_ratio"],
  lower: ["ci_lower", "ci95_lower", "lower"],
  upper: ["ci_upper", "ci95_upper", "upper"],
  n: ["n", "n_total", "sample_size"],
  logRatio: ["log_ratio", "log_or", "log_rr"],
  standardError: ["se", "se_log_ratio", "standard_error"],
} as const;

export type StudyState = "used" | "left out" | "not used";

/** One candidate row of a study's paper: the one standing for the study, or one not used and why. */
export type Candidate = {
  rowId: string;
  used: boolean;
  reason?: AnalysisDrop_Reason;
  row?: ResultRow;
};

export type StudyRow = {
  paperId: string;
  state: StudyState;
  /** Why it is left out or not used. */
  reason: string;
  /** Whether the state or the row standing for it is an agent's act. */
  agent: boolean;
  /** The one line of why, from the study's or the exclusion's own. */
  why: string;
  candidates: Candidate[];
  /** What a previewed proposal does to it, in words. */
  proposed?: string;
};

export const DROP_REASONS: Record<AnalysisDrop_Reason, string> = {
  [AnalysisDrop_Reason.Unspecified]: "Not used",
  [AnalysisDrop_Reason.UnmappedVariant]: "Its variant spelling is in no variant",
  [AnalysisDrop_Reason.NotPicked]: "Another row stands for its study",
  [AnalysisDrop_Reason.OverlapsIncluded]: "Its paper overlaps an included one",
  [AnalysisDrop_Reason.Excluded]: "Its paper is left out",
  [AnalysisDrop_Reason.NoEffect]: "It holds no effect with its interval or counts",
  [AnalysisDrop_Reason.OtherMeasure]: "Its ratio is not the selection's measure",
  [AnalysisDrop_Reason.Derived]: "Its effect is derived, and the selection keeps reported values only",
};

/** An act by a run or a model, rather than a member alone or the software acting for one. */
export const isAgentAct = ({ producer }: Provenance) => Boolean(producer && (producer.model || producer.runId));

const byAgent = (acts: Provenance[] | undefined) => (acts ?? []).some(isAgentAct);

const proposedState = (proposed: Proposed | undefined, paperId: string): string | undefined => {
  const study = changeOf(proposed, AnalysisSpec_Part.Study, paperId);
  const exclusion = changeOf(proposed, AnalysisSpec_Part.Exclusion, paperId);
  if (exclusion) {
    return exclusion.kind === AnalysisSpec_Change_Kind.Removed
      ? "Proposed: put back"
      : exclusion.kind === AnalysisSpec_Change_Kind.Added
        ? "Proposed: left out"
        : "Proposed: reason changed";
  }
  if (study) {
    return study.kind === AnalysisSpec_Change_Kind.Added
      ? "Proposed: used"
      : study.kind === AnalysisSpec_Change_Kind.Removed
        ? "Proposed: not used"
        : "Proposed: another row stands for it";
  }
  return undefined;
};

/** One row per study the spec in view names: its studies, exclusions and the
 *  candidates the saved revision drops, with those the saved revision names and
 *  a proposal removes kept so a proposal can mark them. `view` is the spec in
 *  view, `latest` the saved revision whose preview holds the drops. */
export function studyRows(
  view: AnalysisComparability | undefined,
  latest: { comparability?: AnalysisComparability; inclusion?: AnalysisInclusion } | undefined,
  results: ReadonlyMap<string, Result>,
  proposed?: Proposed,
): StudyRow[] {
  const dropped = latest?.inclusion?.dropped ?? [];
  const papers = new Set<string>();
  for (const source of [view, latest?.comparability]) {
    for (const study of source?.studies ?? []) papers.add(study.paperId);
    for (const exclusion of source?.exclusions ?? []) papers.add(exclusion.paperId);
  }
  for (const drop of dropped) papers.add(drop.paperId);

  return [...papers].map((paperId): StudyRow => {
    const study = view?.studies.find((s) => s.paperId === paperId);
    const exclusion = view?.exclusions.find((e) => e.paperId === paperId);
    const rows = results.get(paperId)?.rows ?? [];
    const own = dropped.filter((drop) => drop.paperId === paperId);
    const rowAt = (rowId: string) => rows.find((row) => row.key === rowId);
    const candidates: Candidate[] = [
      ...(study ? [{ rowId: study.rowId, used: !exclusion, row: rowAt(study.rowId) }] : []),
      ...own
        .filter((drop) => drop.rowId !== study?.rowId)
        .map((drop) => ({ rowId: drop.rowId, used: false, reason: drop.reason, row: rowAt(drop.rowId) })),
    ];
    const state: StudyState = exclusion ? "left out" : study ? "used" : "not used";
    return {
      paperId,
      state,
      reason: exclusion
        ? exclusion.why || "Left out"
        : study
          ? ""
          : DROP_REASONS[own[0]?.reason ?? AnalysisDrop_Reason.Unspecified],
      agent: byAgent(exclusion?.acts) || byAgent(study?.acts),
      why: exclusion ? exclusion.why : (study?.why ?? ""),
      candidates,
      proposed: proposedState(proposed, paperId),
    };
  });
}

/** The agent's choices inside the list: rows whose standing or exclusion an agent made. */
export const agentChoices = (rows: readonly StudyRow[]) => rows.filter((row) => row.agent).length;

/** The exclusions with the paper's added, by the member `userId`. */
export function leaveOut(
  exclusions: readonly AnalysisComparability_Exclusion[],
  paperId: string,
  userId: string,
  now: Date = new Date(),
): AnalysisComparability_Exclusion[] {
  if (exclusions.some((e) => e.paperId === paperId)) return [...exclusions];
  return [
    ...exclusions,
    {
      paperId,
      why: "Left out by the member.",
      acts: [{ producer: { userId, runId: "", role: "", tool: "" }, act: Provenance_Act.Produced, method: "", note: "", time: now.toISOString() }],
    },
  ];
}

/** The exclusions without the paper's. */
export const putBack = (exclusions: readonly AnalysisComparability_Exclusion[], paperId: string) =>
  exclusions.filter((e) => e.paperId !== paperId);

/** A cell of the candidate row among `names`, the first present. */
export const cellOf = (row: ResultRow | undefined, names: readonly string[]): ResultCell | undefined =>
  names.map((name) => row?.cells.find((cell) => cell.field === name)).find(Boolean);

/** A value as the paper printed it. */
export function printed(value: Value): string {
  switch (value.kind) {
    case Value_Kind.Text:
      return value.text;
    case Value_Kind.Number:
      return value.number;
    case Value_Kind.Flag:
      return value.flag ? "yes" : "no";
    case Value_Kind.Term:
      return value.term?.printed || value.term?.id || "";
    case Value_Kind.Quantity:
      return value.quantity?.asPrinted || value.quantity?.value || "";
    case Value_Kind.Missing:
      return value.missing ? `not given (${value.missing.replaceAll("_", " ")})` : "not given";
    default:
      return "";
  }
}

export const printedCell = (cell: ResultCell | undefined) =>
  cell ? cell.values.map(printed).filter(Boolean).join(", ") : "";

/** How a field's values come to be, in words, from the run's frame. */
export function obtained(run: Run | undefined, field: string, schemaVersion?: string): string {
  const frame = run?.frames.find((f) => f.version === schemaVersion) ?? run?.frames.at(-1);
  const found = frame?.entities.flatMap((entity) => entity.fields).find((f) => f.name === field);
  if (!found) return "";
  if (found.computed || found.mode === "computed") return "Derived by a rule";
  if (found.mode === "read") return "Read from the paper's words";
  if (found.mode === "stated") return "Printed in the paper";
  return "Chosen by the extractor";
}

/** Whether a row's estimate is as the paper reports it or derived from other values. */
export function reportedOrDerived(run: Run | undefined, row: ResultRow | undefined, schemaVersion?: string): "Reported" | "Derived" | undefined {
  const cell = cellOf(row, FIELD_NAMES.estimate);
  if (!cell) return undefined;
  return obtained(run, cell.field, schemaVersion) === "Derived by a rule" ? "Derived" : "Reported";
}

/** "1.8 (1.1–2.9)": the estimate and its 95% interval, as printed; a dash where a row holds neither. */
export function estimateText(row: ResultRow | undefined): string {
  const estimate = printedCell(cellOf(row, FIELD_NAMES.estimate));
  if (!estimate) return "—";
  const [lower, upper] = [FIELD_NAMES.lower, FIELD_NAMES.upper].map((names) => printedCell(cellOf(row, names)));
  return lower && upper ? `${estimate} (${lower}–${upper})` : estimate;
}

export const nText = (row: ResultRow | undefined) => printedCell(cellOf(row, FIELD_NAMES.n)) || "—";

/** The row standing for the study, which the table's numbers are read from. */
export const standing = (row: StudyRow): ResultRow | undefined => row.candidates.find((c) => c.used)?.row ?? row.candidates[0]?.row;
