import "@/features/pdf-reader";
import { queryOptions, useQuery } from "@tanstack/react-query";
import type { Analysis } from "@metacensus/library-api";
import { findInPdf, type PdfAnchor } from "@metacensus/library-ui/pdf";
import { apiClient } from "@/lib/apiClient";
import { LOGIN_PATH } from "@/lib/session";
import { papersQuery } from "@/features/papers/data/papers";
import { runsQuery } from "../entry/useDataSets";
import { useStudyData } from "../studies/useStudyData";
import type { SourceContext } from "./model";

/** The file a run read for a paper, as the publication's file route serves it. */
export type PaperFile = { publicationId: string; publicationFileId: string };

export type SourceData = SourceContext & {
  name: (paperId: string) => string;
  /** The file the run read for the paper; none where the run did not record it. */
  fileOf: (paperId: string) => PaperFile | undefined;
};

/** What the canvas's sourced values resolve against: the analysis in view, and
 *  the run's frame, papers and every result it holds, read as the studies read
 *  them once `wanted`, when the member first reaches a sourced value. */
export function useSourceData(
  topicId: string,
  runId: string | undefined,
  schemaVersion: string | undefined,
  analysis: Analysis | undefined,
  wanted: boolean,
): SourceData {
  const runs = useQuery({ ...runsQuery(topicId), enabled: wanted && runId !== undefined });
  const run = wanted ? runs.data?.find((r) => r.id === runId) : undefined;
  const data = useStudyData(topicId, runId, run?.papers.map((p) => p.paperId) ?? [], schemaVersion);
  const papers = useQuery({ ...papersQuery(topicId), enabled: run !== undefined });
  return {
    ...data,
    analysis,
    fileOf: (paperId) => {
      const publicationFileId = run?.papers.find((p) => p.paperId === paperId)?.publicationFileId;
      const publicationId = papers.data?.find((p) => p.id === paperId)?.publicationId;
      return publicationId && publicationFileId ? { publicationId, publicationFileId } : undefined;
    },
  };
}

/** A paper's PDF, and the first place in it that matches what is sought. */
export type Passage = { source: { data: Uint8Array }; anchor?: PdfAnchor };

async function firstMatch(source: Passage["source"], query: string) {
  for await (const { matches } of findInPdf(source, query)) if (matches[0]) return matches[0];
}

/** The file's bytes, fetched with the session's token, and the first of
 *  `sought` its text holds, in order: a result's evidence is the engine's
 *  rendering of the paper, so its place is found by searching the PDF. */
export const passageQuery = (file: PaperFile, sought: readonly string[]) =>
  queryOptions({
    queryKey: ["workbench-passage", file.publicationId, file.publicationFileId, ...sought],
    queryFn: async (): Promise<Passage> => {
      if (!(await apiClient.resume())) window.location.assign(LOGIN_PATH);
      const response = await fetch(apiClient.getPublicationFile(file), { headers: { Authorization: `Bearer ${apiClient.token}` } });
      if (!response.ok) throw new Error(`The paper's file answered ${response.status}.`);
      const source = { data: new Uint8Array(await response.arrayBuffer()) };
      for (const query of sought) {
        const anchor = await firstMatch(source, query);
        if (anchor) return { source, anchor };
      }
      return { source };
    },
    staleTime: Infinity,
    retry: false,
  });
