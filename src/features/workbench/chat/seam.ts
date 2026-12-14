import {
  ApiError,
  AnalysisMessage_Role,
  type AnalysisMessage,
  type AnalysisMessage_About,
  type UnsignedClient,
} from "@metacensus/library-api";
import { whole } from "../proposals/model";
import type { SpecPatch } from "../spec/model";

/** What the member sends; an Explain this carries the element it asks about. */
export type MemberMessage = { text: string; quote?: Quote };

/** The element of the canvas an explanation answers, as the canvas names it and as it reads there. */
export type Quote = { element: string; text: string };

/** One thing the agent sends back. */
export type AgentReply =
  | { kind: "text"; text: string }
  /** A change to the spec, and the effect the agent states it has. The member applies it or not. */
  | { kind: "proposal"; patch: SpecPatch; effect: string }
  | { kind: "explanation"; quote: Quote; text: string };

/** The one seam between the chat and the agent: a spec's conversation, in
 *  which the agent answers a member's message later and never speaks first. */
export type Messages = {
  /** The messages whose seq is after `after`, by seq. */
  list(after: number): Promise<readonly AnalysisMessage[]>;
  /** Sends the member's message, which comes back with its seq. */
  send(message: MemberMessage): Promise<AnalysisMessage>;
};

export const NOT_CONNECTED = "The agent is not connected yet, so it can't answer here. Your plan and data stay yours to edit on the canvas.";

/** A 501 `unimplemented` or 503 `unavailable`: no agent is there to answer. */
export const isNotConnected = (error: unknown) => error instanceof ApiError && (error.status === 501 || error.status === 503);

export const isAgent = (message: AnalysisMessage) => message.role === AnalysisMessage_Role.Agent;

/** A `Quote` names no cell or receipt ref, so it travels as display text alone. */
const aboutOf = ({ text }: Quote): AnalysisMessage_About => ({ analysisId: "", step: "", ref: "", quote: text });

/** The element an agent's `about` names; "Canvas" as `askedOf` names one outside a section. */
const elementOf = ({ cell, ref, step }: AnalysisMessage_About) => (cell ? `${cell.field} of row ${cell.rowId}` : ref || step || "Canvas");

/** An agent's message as the chat draws it. A proposal is the whole spec
 *  update, so its patch names every part; its text is the effect it states. */
export const replyOf = ({ text, about, proposal }: AnalysisMessage): AgentReply => {
  if (proposal) return { kind: "proposal", patch: whole(proposal), effect: text };
  if (about) return { kind: "explanation", quote: { element: elementOf(about), text: about.quote }, text };
  return { kind: "text", text };
};

/** One saved spec's conversation, through the API's analysis message routes. */
export const specMessages = (
  api: Pick<UnsignedClient, "listAnalysisMessages" | "sendAnalysisMessage">,
  topicId: string,
  analysisSpecId: string,
): Messages => ({
  list: (after) => api.listAnalysisMessages({ topicId, analysisSpecId, after }),
  send: ({ text, quote }) => api.sendAnalysisMessage({ topicId, analysisSpecId, text, about: quote && aboutOf(quote) }),
});
