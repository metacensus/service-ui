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

/** A message in flight; a run that started meanwhile follows it. */
type Sending = { text: string };

/** A run and where it started in the thread: after the listed messages up to
 *  `after` (unknown until the first read returns), after the first `unsent`
 *  unsent entries, and after the sends in flight then. */
type Run = { analysis: Analysis; after: number | undefined; unsent: number; sends: Set<Sending> };

const runEntry = ({ analysis }: Run): Entry => ({ from: "run", analysis });

export type ChatState = { thread: readonly Entry[]; composer: string };

/** The chat's thread and composer, and the one way messages reach the agent:
 *  the pane and the canvas's sections both act through it. The thread is the
 *  spec's messages by seq, then the member's messages the API did not take,
 *  each with the line saying why; it is read again while a message is pending. */
export class ChatThread {
  #messages: Messages | undefined;
  #listed = new Map<number, AnalysisMessage>();
  #after = 0;
  /** Whether a read has returned, so `#listed` holds what the spec's thread held then. */
  #hasRead = false;
  #sending: Sending[] = [];
  #unsent: Entry[] = [];
  #runs: Run[] = [];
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

  /** Puts a run the member just started in the thread, after every message it shows now. */
  started = (analysis: Analysis) => {
    this.#runs.push({
      analysis,
      after: this.#hasRead ? (this.#ordered().at(-1)?.seq ?? 0) : undefined,
      unsent: this.#unsent.length,
      sends: new Set(this.#sending),
    });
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
    const sending: Sending = { text: message.text };
    this.#sending.push(sending);
    this.#set({ composer: "" });
    try {
      const sent = await this.#messages.send(message);
      this.#listed.set(sent.seq, sent);
      this.#failure = undefined;
      const followers = this.#followers(sending);
      for (const run of this.#runs) if (run.after === undefined && !followers.includes(run)) run.after = sent.seq - 1;
      for (const run of followers) run.after = Math.max(run.after ?? 0, sent.seq);
    } catch (error) {
      this.#unsent.push({ from: "member", text: message.text }, said(notSent(error)));
      for (const run of this.#followers(sending)) run.unsent = this.#unsent.length;
    } finally {
      this.#sending.splice(this.#sending.indexOf(sending), 1);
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
      this.#hasRead = true;
      const last = this.#ordered().at(-1)?.seq ?? 0;
      for (const run of this.#runs) run.after ??= last;
    } catch (error) {
      if (!first || !isUnserved(error)) this.#failure = isUnserved(error) ? NOT_CONNECTED : NOT_READ;
    }
    this.#set({});
    this.#poll();
  }

  #ordered() {
    return [...this.#listed.values()].sort((a, b) => a.seq - b.seq);
  }

  /** The runs that started after `sending`, which is no longer in flight. */
  #followers(sending: Sending) {
    return this.#runs.filter((run) => run.sends.delete(sending));
  }

  /** The thread's entries in the order the member saw them: the listed
   *  messages, each run before the first message that came after it started,
   *  then the unsent entries, then those in flight, each run after what it
   *  followed. A run whose place among the listed messages is not yet known
   *  comes last of them. */
  #entries(): Entry[] {
    const listed = this.#runs.filter((run) => run.unsent === 0 && run.sends.size === 0);
    const placed = new Set<Run>();
    const before = (seq: number): Entry[] =>
      listed.filter((run) => !placed.has(run) && (run.after === undefined ? seq === Infinity : run.after < seq)).map((run) => (placed.add(run), runEntry(run)));
    const entries = this.#ordered().flatMap((message) => [...before(message.seq), entryOf(message)]);
    entries.push(...before(Infinity));
    const inFlight = (run: Run) => run.sends.size > 0;
    this.#unsent.forEach((entry, i) => {
      entries.push(entry);
      entries.push(...this.#runs.filter((run) => !inFlight(run) && run.unsent === i + 1).map(runEntry));
    });
    entries.push(...this.#sending.map((send): Entry => ({ from: "member", text: send.text })));
    entries.push(...this.#runs.filter(inFlight).map(runEntry));
    return entries;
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
    const status = this.#failure ?? (this.#sending.length > 0 || this.#pending() ? PENDING : undefined);
    const thread = [...this.#entries(), ...(status ? [said(status)] : [])];
    this.#state = { ...this.#state, thread, ...next };
    for (const listener of this.#listeners) listener();
  }
}
