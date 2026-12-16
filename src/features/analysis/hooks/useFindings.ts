import { useQueries, useQuery } from "@tanstack/react-query";
import { RunPaper_Outcome, type Run } from "@metacensus/library-api";
import { papersQuery } from "@/features/papers";
import { resultQuery, resultsQuery, runsQuery } from "@/features/workbench";
import { finishedRunQuery, judgmentsQuery } from "../data/findings";
import { agreement, type Agreement, type PaperResult } from "../model/findings";

/** A paper the run read, with what opens its PDF. */
export type FoundPaper = PaperResult & { publicationId?: string; publicationFileId: string };

export type Findings = { run: Run; papers: FoundPaper[]; agreed: Agreement };

/** The topic's latest finished run, each paper it read with its result, and the run's agreement; `null` for a topic with none. */
export function useFindings(topicId: string) {
  const runs = useQuery(runsQuery(topicId));
  const finished = useQuery({ ...finishedRunQuery(topicId, runs.data ?? []), enabled: runs.isSuccess });
  const runId = finished.data?.run.id ?? "";
  const summaries = useQuery({ ...resultsQuery(topicId, runId), enabled: runId !== "" });
  const results = useQueries({
    queries: (summaries.data ?? []).map((s) => resultQuery(topicId, runId, s.id)),
  });
  const judgments = useQuery({ ...judgmentsQuery(topicId, runId), enabled: runId !== "" });
  const papers = useQuery(papersQuery(topicId));

  // A result that fails to read leaves its paper out; the section waits on every other read.
  const reads = [runs, finished, summaries, judgments, papers];
  const failed = reads.find((r) => r.isError);
  const none = finished.data === null;
  const ready = !none && reads.every((r) => r.isSuccess) && results.every((r) => !r.isPending);

  const data = (): Findings | null | undefined => {
    if (none) return null;
    if (!ready || !finished.data) return undefined;
    const read = new Map(summaries.data!.map((s, i) => [s.paperId, results[i]!]));
    const listed = new Map(papers.data!.map((p) => [p.id, p]));
    return {
      run: finished.data.run,
      papers: finished.data.run.papers.map((p) => ({
        paperId: p.paperId,
        title: listed.get(p.paperId)?.publication.title ?? p.paperId,
        result: read.get(p.paperId)?.data,
        unread:
          p.outcome === RunPaper_Outcome.Failed ? "failed" : read.get(p.paperId)?.isError ? "unreadable" : undefined,
        publicationId: listed.get(p.paperId)?.publicationId,
        publicationFileId: p.publicationFileId,
      })),
      agreed: agreement(finished.data.sets, judgments.data!),
    };
  };

  return {
    data: failed ? undefined : data(),
    error: failed?.error,
    isPending: !failed && !none && !ready,
    refetch: () => reads.filter((r) => r.isError).forEach((r) => void r.refetch()),
  };
}
