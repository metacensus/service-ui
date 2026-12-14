import type { SpecView } from "../spec/model";
import type { Agent, AgentReply, MemberMessage, Quote } from "./seam";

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

const NO_ANSWER = "The agent could not answer. Send your message again.";

export type ChatState = { thread: readonly Entry[]; composer: string };

/** The chat's thread and composer, and the one way messages reach the agent:
 *  the pane and the canvas's sections both act through it. */
export class ChatThread {
  #agent: Agent;
  #state: ChatState = { thread: [], composer: "" };
  #listeners = new Set<() => void>();
  /** The spec in view, sent with each message. */
  spec: SpecView | undefined;

  constructor(agent: Agent) {
    this.#agent = agent;
  }

  getState = (): ChatState => this.#state;

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };

  /** Puts text in the composer, for the member to edit and send. */
  fill = (composer: string) => this.#set({ composer });

  /** Sends the member's message and clears the composer; an empty message is not sent. */
  send = async (message: string) => {
    const text = message.trim();
    if (text) await this.#ask({ text });
  };

  /** Asks the agent to explain an element of the canvas, whose answer quotes it. */
  explain = (quote: Quote) => this.#ask({ text: `Explain this: “${quote.text}”`, quote });

  async #ask(message: MemberMessage) {
    this.#set({ composer: "", thread: [...this.#state.thread, { from: "member", text: message.text }] });
    const replies = await this.#agent
      .reply(message, { spec: this.spec })
      .catch((): AgentReply[] => [{ kind: "text", text: NO_ANSWER }]);
    const { thread, fill } = withReplies(this.#state.thread, replies);
    this.#set(fill === undefined ? { thread } : { thread, composer: fill });
  }

  #set(next: Partial<ChatState>) {
    this.#state = { ...this.#state, ...next };
    for (const listener of this.#listeners) listener();
  }
}
