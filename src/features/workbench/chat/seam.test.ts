import { describe, expect, it } from "vitest";
import { NOT_CONNECTED, notConnectedAgent, scriptedAgent, type AgentReply, type MemberMessage } from "./seam";
import { ChatThread, withReplies, type Entry } from "./thread";

const context = { spec: undefined };

describe("the chat seam", () => {
  it("answers every message, until a chat route exists, that the agent is not connected", async () => {
    expect(await notConnectedAgent.reply({ text: "Hello" }, context)).toEqual([{ kind: "text", text: NOT_CONNECTED }]);
  });

  it("plays a script in order, and answers nothing once it runs out", async () => {
    const proposal: AgentReply = { kind: "proposal", patch: { question: "Q" }, effect: "Renames the exploration." };
    const agent = scriptedAgent([[{ kind: "text", text: "One" }], [proposal]]);
    expect(await agent.reply({ text: "a" }, context)).toEqual([{ kind: "text", text: "One" }]);
    expect(await agent.reply({ text: "b" }, context)).toEqual([proposal]);
    expect(await agent.reply({ text: "c" }, context)).toEqual([]);
  });

  it("adds replies to the thread and sends a fill to the composer", () => {
    const thread: Entry[] = [{ from: "member", text: "Explain" }];
    const explanation: AgentReply = { kind: "explanation", quote: { element: "Measure", text: "Odds ratio" }, text: "Because…" };
    const next = withReplies(thread, [explanation, { kind: "fill", text: "Use a risk ratio" }]);
    expect(next.thread).toEqual([...thread, { from: "agent", reply: explanation }]);
    expect(next.fill).toBe("Use a risk ratio");
  });
});

describe("the chat thread", () => {
  it("fills the composer without sending anything", () => {
    const chat = new ChatThread(notConnectedAgent);
    chat.fill("Why random effects?");
    expect(chat.getState()).toEqual({ thread: [], composer: "Why random effects?" });
  });

  it("sends an element's quote to the agent, and its answer arrives in the thread quoting it", async () => {
    const asked: MemberMessage[] = [];
    const quote = { element: "Step s1", text: "pool(model=random_effects)" };
    const chat = new ChatThread({
      reply: async (message) => {
        asked.push(message);
        return message.quote ? [{ kind: "explanation", quote: message.quote, text: "It allows for differences between studies." }] : [];
      },
    });
    await chat.explain(quote);
    expect(asked).toEqual([{ text: "Explain this: “pool(model=random_effects)”", quote }]);
    expect(chat.getState().thread).toEqual([
      { from: "member", text: "Explain this: “pool(model=random_effects)”" },
      { from: "agent", reply: { kind: "explanation", quote, text: "It allows for differences between studies." } },
    ]);
  });

  it("sends the member's message, clears the composer, and sends nothing empty", async () => {
    const chat = new ChatThread(notConnectedAgent);
    chat.fill("   ");
    await chat.send(chat.getState().composer);
    expect(chat.getState().thread).toEqual([]);
    await chat.send("Hello");
    expect(chat.getState()).toEqual({
      thread: [
        { from: "member", text: "Hello" },
        { from: "agent", reply: { kind: "text", text: NOT_CONNECTED } },
      ],
      composer: "",
    });
  });
});
