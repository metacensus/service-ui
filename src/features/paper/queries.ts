import { apiClient } from "@/lib/apiClient";
import { queryOptions } from "@tanstack/react-query";

/** A paper, then the publication it takes up. */
export const paperQuery = (topicId: string, paperId: string) =>
  queryOptions({
    queryKey: ["paper", topicId, paperId],
    queryFn: async () => {
      const paper = await apiClient.getPaper({ topicId, paperId });
      const publication = await apiClient.getPublication({
        publicationId: paper.publicationId,
      });
      return { paper, publication };
    },
  });
