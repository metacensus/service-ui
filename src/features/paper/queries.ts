import { apiClient } from "@/lib/apiClient";
import { queryOptions } from "@tanstack/react-query";

/** The paper with the publication its route answers it with; none for a removed paper. */
export const paperQuery = (topicId: string, paperId: string) =>
  queryOptions({
    queryKey: ["paper", topicId, paperId],
    queryFn: () => apiClient.getPaper({ topicId, paperId }),
  });
