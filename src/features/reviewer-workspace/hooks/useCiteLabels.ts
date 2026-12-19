"use client";

import { useMemo } from "react";
import type { AnalysisCell } from "@metacensus/library-api";
import { useRunResults } from "../data/api-schema";
import { NO_LABELS } from "../data/api";
import { fieldLabel } from "../model/drilldown/groupedFindings";
import { locateCell } from "../model/cells";
import { useRunSnapshot } from "./useRunSnapshot";

/** A cite as a reader names it: the paper's title and the field's label; the field's label alone until the results are read. */
export function useCiteLabels(topicId: string, runId: string | null, wanted: boolean): (cell: AnalysisCell) => string {
  const { manifestQuery, runLabelsQuery } = useRunSnapshot(topicId);
  const read = useRunResults(topicId, runId, wanted);
  const loaded = useMemo(() => read.results.flatMap((result) => (result ? [result] : [])), [read.results]);
  const labels = runLabelsQuery.data ?? NO_LABELS;
  const papers = manifestQuery.data?.papers;
  return (cell) => {
    const field = fieldLabel(labels, cell.field);
    const place = locateCell(loaded, cell);
    const paper = place && papers?.find((p) => p.paper_id === place.paperId);
    return paper?.title ? `${paper.title}: ${field}` : field;
  };
}
