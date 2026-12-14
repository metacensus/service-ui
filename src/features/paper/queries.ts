import { apiClient } from "@/lib/apiClient";
import { queryOptions } from "@tanstack/react-query";

export const paperQuery = (topicId: string, paperId: string) =>
  queryOptions({
    queryKey: ["paper", topicId, paperId],
    queryFn: async () => {
      const paper = await apiClient.getPaper({ topicId, paperId });
      const publication = await apiClient.unsigned.getPublication({
        publicationId: paper.publicationId,
      });
      return { paper, publication };
    },
  });
