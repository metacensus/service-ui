import { useState } from "react";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AnalysisSpec } from "@metacensus/library-api";
import { apiClient } from "@/lib/apiClient";
import { retryUnlessRefused, runsQuery } from "../entry/useDataSets";
import { applyPatch, contentOf, draftFor, type SpecContent, type SpecPatch, type SpecView } from "./model";
import { writeSpec, type WriteOutcome } from "./write";

export const specQuery = (topicId: string, analysisSpecId: string) =>
  queryOptions({
    queryKey: ["analysis-spec", topicId, analysisSpecId],
    queryFn: () => apiClient.unsigned.getAnalysisSpec({ topicId, analysisSpecId }),
    retry: retryUnlessRefused,
  });

export const STALE_NOTICE = "This exploration has a newer revision, shown now. Your change was not saved: make it again on this one.";

export type SpecSource =
  /** An exploration's spec, read at its latest revision. */
  | { topicId: string; analysisSpecId: string }
  /** A new exploration of a run, held in the app until its selection is complete. */
  | { topicId: string; runId: string; onCreated: (spec: AnalysisSpec) => void };

/** The one place the Workbench reads and writes its `AnalysisSpec`. */
export type SpecHandle = {
  /** What the canvas renders; undefined until the spec, or the run a new exploration starts from, is read. */
  view: SpecView | undefined;
  /** The latest revision; undefined while a new exploration is held. */
  latest: AnalysisSpec | undefined;
  /** Writes a patch over what is in view without its preview. Resolves once
   *  saved, held, or reread after a stale revision; throws any other failure. */
  write: (patch: SpecPatch) => Promise<WriteOutcome>;
  /** Shows a proposal applied over the spec, or, with undefined, the spec alone. */
  preview: (patch: SpecPatch | undefined) => void;
  saving: boolean;
  /** Set when the last write met a newer revision and reread it; cleared by the next saved write. */
  notice: string | undefined;
  isPending: boolean;
  error: unknown;
  refetch: () => void;
};

export function useSpec(source: SpecSource): SpecHandle {
  const { topicId } = source;
  const id = "analysisSpecId" in source ? source.analysisSpecId : undefined;
  const runId = "runId" in source ? source.runId : undefined;
  const onCreated = "onCreated" in source ? source.onCreated : undefined;
  const queryClient = useQueryClient();
  const spec = useQuery({ ...specQuery(topicId, id ?? ""), enabled: id !== undefined });
  const runs = useQuery({ ...runsQuery(topicId), enabled: runId !== undefined });
  const [held, setHeld] = useState<SpecContent>();
  const [proposed, setProposed] = useState<SpecPatch>();
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string>();

  const run = runs.data?.find((r) => r.id === runId);
  const draft = held ?? (run ? draftFor(run.id, run.frames.at(-1)?.version ?? "") : undefined);
  const latest = id === undefined ? undefined : spec.data;
  const base = latest ? contentOf(latest) : draft;

  const view: SpecView | undefined = base && {
    content: proposed ? applyPatch(base, proposed) : base,
    revision: latest?.revision,
    proposed,
  };

  const write = async (patch: SpecPatch) => {
    const writeBase = latest ? { spec: latest } : draft ? { draft } : undefined;
    if (!writeBase) throw new Error("the spec is not read yet");
    setSaving(true);
    try {
      const outcome = await writeSpec(apiClient.unsigned, topicId, writeBase, patch);
      if (outcome.kind === "held") setHeld(outcome.draft);
      else {
        const written = outcome.kind === "stale" ? outcome.latest : outcome.spec;
        queryClient.setQueryData(specQuery(topicId, written.id).queryKey, written);
        void queryClient.invalidateQueries({ queryKey: ["analysis-specs", topicId] });
        setNotice(outcome.kind === "stale" ? STALE_NOTICE : undefined);
        if (outcome.kind === "created") onCreated?.(outcome.spec);
      }
      return outcome;
    } finally {
      setSaving(false);
    }
  };

  const reading = id === undefined ? runs : spec;
  return {
    view,
    latest,
    write,
    preview: setProposed,
    saving,
    notice,
    isPending: reading.isPending,
    error: reading.error ?? (runs.data && !run && runId !== undefined ? new Error(`no run ${runId}`) : null),
    refetch: () => void reading.refetch(),
  };
}
