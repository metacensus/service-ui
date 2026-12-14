import { useEffect, useState } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Analysis } from "@metacensus/library-api";
import { analysesQuery } from "../entry/useExplorations";
import { analysisQuery, isRunning } from "../run/query";

/** The exploration's analyses, oldest first, and which one the canvas shows. */
export type ShelfState = {
  analyses: readonly Analysis[];
  /** The analysis in view, if any. */
  selected: Analysis | undefined;
  select: (analysisId: string) => void;
  /** Puts a just-started analysis on the shelf; it comes into view once it ends. */
  add: (analysis: Analysis) => void;
};

/** Which analysis is in view: the one chosen, else the latest that has ended, else the latest. */
export const inView = (analyses: readonly Analysis[], chosen: string | undefined) =>
  analyses.find((a) => a.id === chosen) ?? analyses.filter((a) => !isRunning(a)).at(-1) ?? analyses.at(-1);

/** The shelf's state: `ListAnalyses` filtered to the spec, each running one
 *  polled through `GetAnalysis` until it ends. */
export function useShelf(topicId: string, analysisSpecId: string | undefined): ShelfState {
  const queryClient = useQueryClient();
  const list = useQuery(analysesQuery(topicId));
  const listed = (list.data ?? []).filter((a) => analysisSpecId !== undefined && a.analysisSpecId === analysisSpecId);
  const polled = useQueries({
    queries: listed.filter(isRunning).map((a) => ({ ...analysisQuery(topicId, a.id), initialData: a })),
  });
  const fresh = new Map(polled.flatMap((q) => (q.data ? [[q.data.id, q.data] as const] : [])));
  const analyses = listed.map((a) => fresh.get(a.id) ?? a);

  const [chosen, setChosen] = useState<string>();
  const [pending, setPending] = useState<string>();
  const ended = pending !== undefined && analyses.some((a) => a.id === pending && !isRunning(a));
  useEffect(() => {
    if (!ended) return;
    setChosen(pending);
    setPending(undefined);
  }, [ended, pending]);

  return {
    analyses,
    selected: inView(analyses, chosen),
    select: setChosen,
    add: (analysis) => {
      queryClient.setQueryData(analysesQuery(topicId).queryKey, (old) => [...(old ?? []), analysis]);
      setPending(analysis.id);
      // The one in view stays until the new one ends.
      setChosen((current) => current ?? inView(analyses, undefined)?.id);
    },
  };
}
