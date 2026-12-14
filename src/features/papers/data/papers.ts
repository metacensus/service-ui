// Every unsigned call this feature makes is here, so library-api#242's move of
// them to `client.unsigned` changes one place.
import { apiClient } from "@/lib/apiClient";
import type { PaperRecord, Publication, PublicationCreateRequest } from "@metacensus/library-api";
import { queryOptions } from "@tanstack/react-query";

/** A topic's paper beside the publication it takes up. */
export type PaperRow = PaperRecord & { publication: Publication };

/**
 * A topic's papers, each with its publication. The one place that fetches a
 * publication per paper, until the contract answers a paper with its
 * publication (library-api#135).
 */
export const papersQuery = (topicId: string) =>
  queryOptions({
    queryKey: ["papers", topicId],
    queryFn: async (): Promise<PaperRow[]> => {
      const papers = await apiClient.listPapers({ topicId });
      return Promise.all(
        papers.map(async (paper) => ({
          ...paper,
          publication: await apiClient.unsigned.getPublication({ publicationId: paper.publicationId }),
        }))
      );
    },
  });

/** The publication an identifier resolves to, stored on first lookup. */
export const lookUpPublication = (request: PublicationCreateRequest) =>
  apiClient.unsigned.createPublication(request);

export const addPaper = (topicId: string, publicationId: string) =>
  apiClient.createPaper({ topicId, content: { topicId, publicationId } });
