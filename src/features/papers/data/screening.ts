import { apiClient } from "@/lib/apiClient";
import type { PropRecord } from "@metacensus/library-api";
import { queryOptions } from "@tanstack/react-query";
import { SCREENINGS, type ScreeningType } from "../model/screening";

/** Prefix of every screening read of a topic, so one invalidation refreshes them all. */
export const screeningKey = (topicId: string) => ["screening", topicId] as const;

/** A topic's screening props, read by type. */
export const screeningQuery = (topicId: string) =>
  queryOptions({
    queryKey: [...screeningKey(topicId), "topic"],
    queryFn: async (): Promise<PropRecord[]> =>
      (await Promise.all(SCREENINGS.map(({ type }) => apiClient.listProps({ topicId, type })))).flat(),
  });

/** One paper's props, read by its id. */
export const paperScreeningQuery = (topicId: string, paperId: string) =>
  queryOptions({
    queryKey: [...screeningKey(topicId), "paper", paperId],
    queryFn: () => apiClient.listProps({ topicId, paperId }),
  });

/** A member proposes that the paper passes a screening, one signed write. */
export const proposeScreening = (topicId: string, paperId: string, type: ScreeningType, description: string) =>
  apiClient.createProp({
    topicId,
    content: { topicId, type, description, subject: { paperId } },
  });
