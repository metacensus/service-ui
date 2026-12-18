import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalysisMessage_Role, type AnalysisMessage } from "@metacensus/library-api";
import { codedFailure } from "@/test/codedFailure";
import { FixtureBuilder, proposalOver, sampleFixture } from "../fake/fixtures";
import { NOT_CONNECTED, replyOf, specMessages, type Messages } from "./seam";
import { POLL_MS } from "../run/query";
import { ChatThread, NO_SANDBOX, NOT_READ, NOT_SAVED, NOT_SENT, PENDING } from "./thread";

const URL = "/api/topic/t1/analysis-spec/as1/message";
const message = (seq: number, role: AnalysisMessage_Role, text: string, more: Partial<AnalysisMessage> = {}): AnalysisMessage => ({
  topicId: "t1",
  analysisSpecId: "as1",
  seq,
  role,
  userId: role === AnalysisMessage_Role.Member ? "u1" : "",
  text,
  ...more,
});
const mine = (seq: number, text: string) => message(seq, AnalysisMessage_Role.Member, text);
const agents = (seq: number, text: string, more?: Partial<AnalysisMessage>) => message(seq, AnalysisMessage_Role.Agent, text, more);
const said = (text: string) => ({ from: "agent", reply: { kind: "text", text } });

/** Messages over a server that holds `held`, answering each list from its `after`. */
const server = (held: AnalysisMessage[] = []) => {
  const list = vi.fn(async (after: number) => held.filter((m) => m.seq > after));
  const send = vi.fn(async ({ text }: { text: string }) => {
    const sent = mine(held.length + 1, text);
    held.push(sent);
    return sent;
  });
  return { held, messages: { list, send } satisfies Messages };
};

describe("the chat seam", () => {
  it("draws an agent's proposal as its whole update, an about as an explanation, and the rest as text", () => {
    const spec = sampleFixture().specs[0]!;
    const proposal = proposalOver(spec, { question: "Q" });
    expect(replyOf(agents(2, "Renames it.", { proposal }))).toMatchObject({ kind: "proposal", effect: "Renames it.", patch: { question: "Q", plan: spec.plan } });
    expect(replyOf(agents(2, "Because…", { about: { analysisId: "", step: "", ref: "", quote: "Odds ratio" } }))).toEqual({
      kind: "explanation",
      quote: { element: "Canvas", text: "Odds ratio" },
      text: "Because…",
    });
    expect(replyOf(agents(2, "Hello"))).toEqual({ kind: "text", text: "Hello" });
  });

  it("sends an Explain this's quote as the message's about", async () => {
    const sendAnalysisMessage = vi.fn(async () => mine(1, "x"));
    const messages = specMessages({ sendAnalysisMessage, listAnalysisMessages: vi.fn() }, "t1", "as1");
    await messages.send({ text: "Explain this: “1.8”", quote: { element: "Study 1", text: "1.8" } });
    expect(sendAnalysisMessage).toHaveBeenCalledWith({
      topicId: "t1",
      analysisSpecId: "as1",
      text: "Explain this: “1.8”",
      about: { analysisId: "", step: "", ref: "", quote: "1.8" },
    });
  });
});

describe("the chat thread", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("lists the spec's messages by seq, each by its role", async () => {
    const { messages } = server([mine(1, "Pool?"), agents(2, "Yes.")]);
    const chat = new ChatThread(messages);
    chat.open();
    await vi.runOnlyPendingTimersAsync();
    expect(chat.getState().thread).toEqual([{ from: "member", text: "Pool?" }, said("Yes.")]);
    chat.close();
  });

  it("shows a sent message at once, pending, and reads again after it until the agent answers", async () => {
    const { held, messages } = server();
    const chat = new ChatThread(messages);
    chat.open();
    await vi.runOnlyPendingTimersAsync();
    const sent = chat.send("Pool?");
    expect(chat.getState()).toEqual({ thread: [{ from: "member", text: "Pool?" }, said(PENDING)], composer: "" });
    await sent;

    await vi.advanceTimersByTimeAsync(POLL_MS);
    expect(messages.list).toHaveBeenLastCalledWith(0);
    expect(chat.getState().thread).toEqual([{ from: "member", text: "Pool?" }, said(PENDING)]);

    held.push(agents(2, "Three can."));
    await vi.advanceTimersByTimeAsync(POLL_MS);
    expect(messages.list).toHaveBeenLastCalledWith(1);
    expect(chat.getState().thread).toEqual([{ from: "member", text: "Pool?" }, said("Three can.")]);

    const reads = messages.list.mock.calls.length;
    await vi.advanceTimersByTimeAsync(POLL_MS * 3);
    expect(messages.list).toHaveBeenCalledTimes(reads);
    chat.close();
  });

  it("keeps the not-connected line on a 501 or 503, and leaves the thread empty when only the first read meets one", async () => {
    for (const status of [501, 503]) {
      const failure = codedFailure("POST", URL, status, status === 501 ? "unimplemented" : "unavailable");
      const chat = new ChatThread({ list: () => Promise.reject(failure), send: () => Promise.reject(failure) });
      chat.open();
      await vi.runOnlyPendingTimersAsync();
      expect(chat.getState().thread).toEqual([]);
      await chat.send("Hello");
      expect(chat.getState().thread).toEqual([{ from: "member", text: "Hello" }, said(NOT_CONNECTED)]);
    }
  });

  it("shows the error state on any other failure, to send or to read", async () => {
    const failure = codedFailure("POST", URL, 422, "invalid_content");
    const sending = new ChatThread({ list: async () => [], send: () => Promise.reject(failure) });
    await sending.send("Hello");
    expect(sending.getState().thread).toEqual([{ from: "member", text: "Hello" }, said(NOT_SENT)]);

    const reading = new ChatThread({ list: () => Promise.reject(codedFailure("GET", URL, 500)), send: vi.fn() });
    reading.open();
    await vi.runOnlyPendingTimersAsync();
    expect(reading.getState().thread).toEqual([said(NOT_READ)]);
  });

  it("asks for a sandbox when the spec names none", async () => {
    const chat = new ChatThread({ list: async () => [], send: () => Promise.reject(codedFailure("POST", URL, 409, "sandbox_required")) });
    await chat.send("Hello");
    expect(chat.getState().thread).toEqual([{ from: "member", text: "Hello" }, said(NO_SANDBOX)]);
  });

  it("says from the start, and to each send, that a held exploration has no conversation yet", async () => {
    const chat = new ChatThread(undefined);
    expect(chat.getState().thread).toEqual([said(NOT_SAVED)]);
    chat.fill("Hello");
    await chat.send(chat.getState().composer);
    expect(chat.getState()).toEqual({ thread: [said(NOT_SAVED), { from: "member", text: "Hello" }, said(NOT_SAVED)], composer: "" });
  });

  it("places a started run after the messages listed when it started, and before those that come later", async () => {
    const { held, messages } = server([mine(1, "Pool?"), agents(2, "Yes.")]);
    const chat = new ChatThread(messages);
    chat.open();
    await vi.runOnlyPendingTimersAsync();
    const [analysis] = new FixtureBuilder().spec("as1").analysis("a1", "as1", "Running").build().analyses;
    chat.started(analysis!);
    expect(chat.getState().thread).toEqual([{ from: "member", text: "Pool?" }, said("Yes."), { from: "run", analysis }]);

    const sent = chat.send("And now?");
    await sent;
    held.push(agents(4, "Same."));
    await vi.advanceTimersByTimeAsync(POLL_MS);
    expect(chat.getState().thread).toEqual([
      { from: "member", text: "Pool?" },
      said("Yes."),
      { from: "run", analysis },
      { from: "member", text: "And now?" },
      said("Same."),
    ]);
    chat.close();
  });

  it("places a run after a message that failed to send, and after one still in flight", async () => {
    const [analysis] = new FixtureBuilder().spec("as1").analysis("a1", "as1", "Running").build().analyses;
    const run = { from: "run", analysis };
    const failing = new ChatThread({ list: async () => [], send: () => Promise.reject(codedFailure("POST", URL, 500)) });
    await failing.send("Hello");
    failing.started(analysis!);
    expect(failing.getState().thread).toEqual([{ from: "member", text: "Hello" }, said(NOT_SENT), run]);

    let settle: (message: AnalysisMessage) => void = () => undefined;
    const slow = new ChatThread({ list: async () => [], send: () => new Promise((resolve) => (settle = resolve)) });
    const sending = slow.send("Pool?");
    slow.started(analysis!);
    expect(slow.getState().thread).toEqual([{ from: "member", text: "Pool?" }, run, said(PENDING)]);
    settle(mine(1, "Pool?"));
    await sending;
    expect(slow.getState().thread).toEqual([{ from: "member", text: "Pool?" }, run, said(PENDING)]);
  });

  it("shows a run started before the first read returns at once, and after the messages that read lists", async () => {
    const { messages } = server([mine(1, "Pool?"), agents(2, "Yes.")]);
    const chat = new ChatThread(messages);
    const [analysis] = new FixtureBuilder().spec("as1").analysis("a1", "as1", "Running").build().analyses;
    const run = { from: "run", analysis };
    chat.started(analysis!);
    expect(chat.getState().thread).toEqual([run]);
    chat.open();
    await vi.runOnlyPendingTimersAsync();
    expect(chat.getState().thread).toEqual([{ from: "member", text: "Pool?" }, said("Yes."), run]);
    chat.close();
  });

  it("keeps a run started before the first read returns above a message sent before it returns, and shows it when the read fails", async () => {
    const [analysis] = new FixtureBuilder().spec("as1").analysis("a1", "as1", "Running").build().analyses;
    const run = { from: "run", analysis };
    let release: (messages: AnalysisMessage[]) => void = () => undefined;
    const chat = new ChatThread({ list: () => new Promise((resolve) => (release = resolve)), send: async ({ text }) => mine(3, text) });
    chat.open();
    chat.started(analysis!);
    await chat.send("Pool?");
    expect(chat.getState().thread).toEqual([run, { from: "member", text: "Pool?" }, said(PENDING)]);
    release([mine(1, "Earlier"), agents(2, "Hi.")]);
    await vi.runOnlyPendingTimersAsync();
    expect(chat.getState().thread.slice(0, 4)).toEqual([{ from: "member", text: "Earlier" }, said("Hi."), run, { from: "member", text: "Pool?" }]);
    chat.close();

    const failing = new ChatThread({ list: () => Promise.reject(codedFailure("GET", URL, 500)), send: vi.fn() });
    failing.started(analysis!);
    failing.open();
    await vi.runOnlyPendingTimersAsync();
    expect(failing.getState().thread).toEqual([run, said(NOT_READ)]);
    failing.close();
  });

  it("sends nothing empty", async () => {
    const { messages } = server();
    const chat = new ChatThread(messages);
    chat.fill("   ");
    await chat.send(chat.getState().composer);
    expect(messages.send).not.toHaveBeenCalled();
  });
});
