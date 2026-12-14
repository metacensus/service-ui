import { ApiError } from "@metacensus/library-api";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import type { Protocol } from "../model/protocol";
import {
  createProtocol,
  getProtocol,
  updateProtocol,
  type ProtocolRecord,
} from "./protocolApi";

/** A topic's protocol, or `null` when it has none. */
export const protocolQuery = (topicId: string) =>
  queryOptions({
    queryKey: ["protocol", topicId],
    queryFn: (): Promise<ProtocolRecord | null> =>
      getProtocol({ topicId }).catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }),
  });

export const useProtocol = (topicId: string) => useQuery(protocolQuery(topicId));

/** Saves `topicId`'s protocol: a create when it has none, else an update. */
export function useSaveProtocol(topicId: string, exists: boolean) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (content: Protocol) =>
      exists
        ? updateProtocol({ topicId, protocolId: content.protocolId, content })
        : createProtocol({ topicId, content }),
    onSuccess: async (saved) => {
      client.setQueryData(protocolQuery(topicId).queryKey, saved);
      // The topic pages read the protocol under this key until
      // metacensus/service-ui-app#104 moves them to `protocolQuery`.
      await client.invalidateQueries({ queryKey: [`topic-protocol-${topicId}`] });
    },
  });
}
