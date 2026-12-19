import { AnalysisChatMessage_Role, type RunChatMessage, type UnsignedClient } from "@metacensus/library-api";

/** The one seam between Data's chat and the agent: the member's own conversation about a run, in which the agent answers later and never speaks first. */
export type RunMessages = {
  list(after: number): Promise<readonly RunChatMessage[]>;
  send(text: string): Promise<RunChatMessage>;
};

export const isAgent = (message: RunChatMessage) => message.role === AnalysisChatMessage_Role.Agent;

/** One run's conversation, through the API's run message routes. */
export const runMessages = (
  api: Pick<UnsignedClient, "listRunChatMessages" | "sendRunChatMessage">,
  topicId: string,
  runId: string
): RunMessages => ({
  list: (after) => api.listRunChatMessages({ topicId, runId, after }),
  send: (text) => api.sendRunChatMessage({ topicId, runId, text }),
});
