import { ApiError, type Analysis, type AnalysisMessage } from "@metacensus/library-api";
import { POLL_MS } from "../run/query";
import { isUnserved } from "@/lib/apiClient";
import { isAgent, NOT_CONNECTED, replyOf, type AgentReply, type MemberMessage, type Messages, type Quote } from "./seam";

/** One entry of the thread. */
export type Entry =
  | { from: "member"; text: string }
  | { from: "agent"; reply: AgentReply }
  /** A run the member started, drawn where it started and followed to its end. */
  | { from: "run"; analysis: Analysis };

/** What an empty thread offers to send, at most three. */
export const SUGGESTIONS = [
  "What does this data set hold?",
  "Which studies can be pooled?",
  "Suggest a model for these studies",
] as const;

/** What the thread says while a member's message has no agent message after it. */
export const PENDING = "The agent will answer here.";
export const NOT_SENT = "Your message was not sent. Send it again.";
export const NO_SANDBOX = "Choose a sandbox in the chat's header, then send your message again.";
export const NOT_READ = "The thread could not be read. Reload the page to try again.";
/** A new exploration has no spec yet, so no conversation. */
export const NOT_SAVED = "The agent answers here once this exploration is saved: pick its outcome, exposure, comparator and measure.";

const notSent = (error: unknown) =>
  isUnserved(error)
    ? NOT_CONNECTED
    : error instanceof ApiError && error.failure?.code === "sandbox_required"
      ? NO_SANDBOX
      : NOT_SENT;

const said = (text: string): Entry => ({ from: "agent", reply: { kind: "text", text } });
const entryOf = (message: AnalysisMessage): Entry =>
  isAgent(message) ? { from: "agent", reply: replyOf(message) } : { from: "member", text: message.text };

export type ChatState = { thread: readonly Entry[]; composer: string };

/** The chat's thread and composer, and the one way messages reach the agent:
 *  the pane and the canvas's sections both act through it. The thread is the
 *  spec's messages by seq, then the member's messages the API did not take,
 *  each with the line saying why; it is read again while a message is pending. */
export class ChatThread {
  #messages: Messages | undefined;
  #listed = new Map<number, AnalysisMessage>();
  #after = 0;
  #sending: string[] = [];
  #unsent: Entry[] = [];
  #runs: { after: number; analysis: Analysis }[] = [];
  #failure: string | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #open = false;
  #state: ChatState = { thread: [], composer: "" };
  #listeners = new Set<() => void>();

  /** `messages` is undefined while the exploration is held in the app, whose
   *  thread says so from the start, in place of the suggestions. */
  constructor(messages: Messages | undefined) {
    this.#messages = messages;
    if (!messages) {
      this.#unsent.push(said(NOT_SAVED));
      this.#set({});
    }
  }

  getState = (): ChatState => this.#state;

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };

  /** Reads the thread, and keeps reading it while a message is pending, until `close`. */
  open = () => {
    this.#open = true;
    void this.#read(true);
  };

  close = () => {
    this.#open = false;
    clearTimeout(this.#timer);
    this.#timer = undefined;
  };

  /** Puts a run the member just started in the thread, after the messages listed so far. */
  started = (analysis: Analysis) => {
    this.#runs.push({ after: this.#ordered().at(-1)?.seq ?? 0, analysis });
    this.#set({});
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
    if (!this.#messages) {
      this.#unsent.push({ from: "member", text: message.text }, said(NOT_SAVED));
      return this.#set({ composer: "" });
    }
    this.#sending.push(message.text);
    this.#set({ composer: "" });
    try {
      const sent = await this.#messages.send(message);
      this.#listed.set(sent.seq, sent);
      this.#failure = undefined;
    } catch (error) {
      this.#unsent.push({ from: "member", text: message.text }, said(notSent(error)));
    } finally {
      this.#sending.splice(this.#sending.indexOf(message.text), 1);
      this.#set({});
    }
    this.#poll();
  }

  /** Reads the messages after the last read. A first read that finds no agent
   *  connected leaves the thread empty; a later one says so, and any other
   *  failure shows the error state. */
  async #read(first = false) {
    if (!this.#messages) return;
    try {
      for (const message of await this.#messages.list(this.#after)) {
        this.#listed.set(message.seq, message);
        this.#after = Math.max(this.#after, message.seq);
      }
    } catch (error) {
      if (!first || !isUnserved(error)) this.#failure = isUnserved(error) ? NOT_CONNECTED : NOT_READ;
    }
    this.#set({});
    this.#poll();
  }

  #ordered() {
    return [...this.#listed.values()].sort((a, b) => a.seq - b.seq);
  }

  /** The listed messages as entries, each run before the first message that came after it started. */
  #listedEntries(): Entry[] {
    const entries: Entry[] = [];
    let placed = 0;
    const runEntries = (before: number): Entry[] => {
      const out: Entry[] = [];
      for (; placed < this.#runs.length && this.#runs[placed]!.after < before; placed++)
        out.push({ from: "run", analysis: this.#runs[placed]!.analysis });
      return out;
    };
    for (const message of this.#ordered()) entries.push(...runEntries(message.seq), entryOf(message));
    return [...entries, ...runEntries(Infinity)];
  }

  #pending() {
    const last = this.#ordered().at(-1);
    return this.#failure === undefined && last !== undefined && !isAgent(last);
  }

  #poll() {
    if (!this.#open || this.#timer || !this.#pending()) return;
    this.#timer = setTimeout(() => {
      this.#timer = undefined;
      if (this.#open) void this.#read();
    }, POLL_MS);
  }

  #set(next: Partial<ChatState>) {
    const listed = this.#listedEntries();
    const sending = this.#sending.map((text): Entry => ({ from: "member", text }));
    const status = this.#failure ?? (this.#sending.length > 0 || this.#pending() ? PENDING : undefined);
    const thread = [...listed, ...this.#unsent, ...sending, ...(status ? [said(status)] : [])];
    this.#state = { ...this.#state, thread, ...next };
    for (const listener of this.#listeners) listener();
  }
}
