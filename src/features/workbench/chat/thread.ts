import type { AgentReply } from "./seam";

/** One entry of the thread. A fill is not an entry: it goes to the composer. */
export type Entry =
  | { from: "member"; text: string }
  | { from: "agent"; reply: Exclude<AgentReply, { kind: "fill" }> };

/** The thread with the agent's replies added, and the composer's text if a reply fills it. */
export const withReplies = (thread: readonly Entry[], replies: readonly AgentReply[]): { thread: Entry[]; fill?: string } => {
  const next = [...thread];
  let fill: string | undefined;
  for (const reply of replies) {
    if (reply.kind === "fill") fill = reply.text;
    else next.push({ from: "agent", reply });
  }
  return { thread: next, fill };
};

/** What an empty thread offers to send, at most three. */
export const SUGGESTIONS = [
  "What does this data set hold?",
  "Which studies can be pooled?",
  "Suggest a model for these studies",
] as const;
