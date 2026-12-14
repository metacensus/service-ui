// Every unsigned call this feature makes is here, so library-api#242's move of
// them to `client.unsigned` changes one place.
import { apiClient } from "@/lib/apiClient";
import type { PaperRecord, Publication, PublicationCreateRequest } from "@metacensus/library-api";
import { queryOptions } from "@tanstack/react-query";

/** A topic's paper with the publication it takes up. */
export type PaperRow = PaperRecord & { publication: Publication };

/** A topic's papers, each answered with its publication; a removed paper names none. */
export const papersQuery = (topicId: string) =>
  queryOptions({
    queryKey: ["papers", topicId],
    queryFn: async (): Promise<PaperRow[]> =>
      (await apiClient.listPapers({ topicId })).filter(
        (paper): paper is PaperRow => paper.publication !== undefined,
      ),
  });

/** The publication an identifier resolves to, stored on first lookup. */
export const lookUpPublication = (request: PublicationCreateRequest) =>
  apiClient.unsigned.createPublication(request);

export const addPaper = (topicId: string, publicationId: string) =>
  apiClient.createPaper({ topicId, content: { topicId, publicationId } });
