import { describe, expect, it } from "vitest";
import { NOT_CONNECTED, notConnectedAgent, scriptedAgent, type AgentReply } from "./seam";
import { withReplies, type Entry } from "./thread";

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
