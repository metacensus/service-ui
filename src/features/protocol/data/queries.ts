import { ApiError, type Protocol } from "@metacensus/library-api";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { apiClient } from "@/lib/apiClient";
import { toSections } from "../model/protocol";

const status = (error: unknown) => (error instanceof ApiError ? error.status : undefined);

/** Every protocol route answers 503 while the API's store holds no protocols. */
export const unavailable = (error: unknown) => status(error) === 503;

/** A topic's protocol, or `null` when it has none. */
export const protocolQuery = (topicId: string) =>
  queryOptions({
    queryKey: ["protocol", topicId],
    queryFn: (): Promise<Protocol | null> =>
      apiClient.unsigned.getProtocol({ topicId }).catch((error: unknown) => {
        if (status(error) === 404) return null;
        throw error;
      }),
  });

export const useProtocol = (topicId: string) => useQuery(protocolQuery(topicId));

/** Saves a draft of `topicId`'s protocol: a create when the draft has no id,
 *  else an update. The answer, every id minted, replaces the cached protocol. */
export function useSaveProtocol(topicId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (draft: Protocol) =>
      draft.id === ""
        ? apiClient.unsigned.createProtocol({ topicId, sections: toSections(draft) })
        : apiClient.unsigned.updateProtocol({
            topicId,
            protocolId: draft.id,
            sections: toSections(draft),
          }),
    onSuccess: (saved) => client.setQueryData(protocolQuery(topicId).queryKey, saved),
  });
}

/** Why a save failed, in words. */
export function saveError(error: unknown): string {
  switch (status(error)) {
    case 503:
      return "Saving protocols is not available yet.";
    case 409:
      return "This topic has a protocol already. Close this and edit that one.";
    case 400:
      return "The protocol changed since it was opened, or holds an element it can't. Reopen it and try again.";
    case 403:
      return "Only the topic's members can save its protocol.";
    case 404:
      return "This topic or its protocol no longer exists.";
    case undefined:
      if (error instanceof Error) return error.message;
  }
  return "We couldn't save the protocol. Try again.";
}
