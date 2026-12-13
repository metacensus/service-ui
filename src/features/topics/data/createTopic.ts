import { apiClient } from "@/lib/apiClient";
import { mutationOptions, type QueryClient } from "@tanstack/react-query";
import type { TopicRecord } from "@metacensus/library-api";

export type TopicContent = Pick<TopicRecord, "name" | "description">;

/** The signed create, which refreshes the topics and then hands back. */
export const createTopicMutation = (queryClient: QueryClient, onCreated: () => void) =>
  mutationOptions({
    mutationFn: (content: TopicContent) => apiClient.createTopic({ content }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["topics"] });
      onCreated();
    },
  });
