import {
  AnalysisDrop_Reason,
  AnalysisNotPoolable_Reason,
  type AnalysisDrop,
  type AnalysisPreview,
  type Result,
  type Run,
} from "@metacensus/library-api";
import { RESULT_FIELDS } from "@/features/reviewer-workspace/model/drilldown/fieldMap";
import type { SpecContent } from "../spec/model";

/** A study as the fake reckons it: its paper and the row that stands for it. */
export type ReckonedStudy = { paperId: string; rowId: string };

/** The preview a revision's content selects, as the fake reckons it: every row
 *  of the selection's run is a candidate, since the fake tests no filter. A
 *  paper excluded, or dropped by an overlap, uses none of its rows; any other
 *  uses the row its study names, else its first, and drops the rest as not
 *  picked. Where the run's frame holds an effect field, a row without one has
 *  no effect and stands for no study. */
export const previewOf = (content: SpecContent, runs: readonly Run[], results: readonly Result[]): AnalysisPreview =>
  reckon(content, runs, results).preview;

/** The studies the preview counts, each with the row that stands for it: what a run of the revision pools. */
export const studiesOf = (content: SpecContent, runs: readonly Run[], results: readonly Result[]): ReckonedStudy[] =>
  reckon(content, runs, results).studies;

function reckon(content: SpecContent, runs: readonly Run[], results: readonly Result[]): { preview: AnalysisPreview; studies: ReckonedStudy[] } {
  const runId = content.selection?.runId;
  const run = runs.find((r) => r.id === runId);
  const effects = Boolean(
    run?.frames.some((frame) => frame.entities.some((entity) => entity.fields.some((f) => f.name === RESULT_FIELDS.estimate))),
  );
  const comparability = content.comparability;
  const out = new Set([
    ...(comparability?.exclusions ?? []).map((e) => e.paperId),
    ...(comparability?.overlaps ?? []).map((o) => o.droppedPaperId),
  ]);
  const excluded = new Set((comparability?.exclusions ?? []).map((e) => e.paperId));
  const papers = results.filter((r) => r.runId === runId);
  const dropped: AnalysisDrop[] = [];
  const studies: ReckonedStudy[] = [];
  for (const { paperId, rows } of papers) {
    const drop = (rowId: string, reason: AnalysisDrop_Reason) => dropped.push({ paperId, rowId, reason });
    const usable = rows.filter((row) => !effects || row.cells.some((c) => c.field === RESULT_FIELDS.estimate));
    const named = comparability?.studies.find((s) => s.paperId === paperId)?.rowId;
    const used = out.has(paperId) ? undefined : (usable.find((row) => row.key === named) ?? usable[0]);
    if (used) studies.push({ paperId, rowId: used.key });
    for (const row of rows) {
      if (row === used) continue;
      if (out.has(paperId)) drop(row.key, excluded.has(paperId) ? AnalysisDrop_Reason.Excluded : AnalysisDrop_Reason.OverlapsIncluded);
      else if (!usable.includes(row)) drop(row.key, AnalysisDrop_Reason.NoEffect);
      else drop(row.key, AnalysisDrop_Reason.NotPicked);
    }
  }
  return {
    preview: {
      inclusion: {
        papers: papers.length,
        candidates: papers.reduce((n, r) => n + r.rows.length, 0),
        studies: studies.length,
        dropped,
      },
      notPoolable: studies.length < 2 ? [AnalysisNotPoolable_Reason.FewerThanTwoStudies] : [],
    },
    studies,
  };
}
