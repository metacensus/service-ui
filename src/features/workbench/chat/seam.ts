import type { SpecPatch, SpecView } from "../spec/model";

/** What the member sends. */
export type MemberMessage = { text: string };

/** The element of the canvas an explanation answers, as the canvas names it and as it reads there. */
export type Quote = { element: string; text: string };

/** One thing the agent sends back. */
export type AgentReply =
  | { kind: "text"; text: string }
  /** A change to the spec, and the effect the agent states it has. The member applies it or not. */
  | { kind: "proposal"; patch: SpecPatch; effect: string }
  | { kind: "explanation"; quote: Quote; text: string }
  /** Puts words in the composer for the member to edit and send. */
  | { kind: "fill"; text: string };

/** The one seam between the chat and the agent. The agent answers a member's
 *  message and never speaks first. */
export type Agent = {
  reply(message: MemberMessage, context: { spec: SpecView | undefined }): Promise<readonly AgentReply[]>;
};

export const NOT_CONNECTED = "The agent is not connected yet, so it can't answer here. Your plan and data stay yours to edit on the canvas.";

/** The app's agent until the contract holds a chat route. */
export const notConnectedAgent: Agent = {
  reply: async () => [{ kind: "text", text: NOT_CONNECTED }],
};

/** An agent that answers the nth message with the nth set of replies, and
 *  with nothing once the script runs out. */
export const scriptedAgent = (script: readonly (readonly AgentReply[])[]): Agent => {
  let next = 0;
  return { reply: async () => script[next++] ?? [] };
};

declare global {
  interface Window {
    /** A browser spec's script for the agent, set by `page.addInitScript` before the app loads. */
    workbenchScript?: AgentReply[][];
  }
}

/** The agent the Workbench talks to: a browser spec's script where one is set, else the not-connected agent. */
export const appAgent = (): Agent =>
  typeof window !== "undefined" && window.workbenchScript ? scriptedAgent(window.workbenchScript) : notConnectedAgent;
