import { describe, expect, it, vi } from "vitest";
import { agentMessage as agents, memberMessage as mine, proposalOver, sampleFixture } from "../fake/fixtures";
import { replyOf, specMessages } from "./seam";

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
    const sendAnalysisChatMessage = vi.fn(async () => mine(1, "x"));
    const messages = specMessages({ sendAnalysisChatMessage, listAnalysisChatMessages: vi.fn() }, "t1", "as1");
    await messages.send({ text: "Explain this: “1.8”", quote: { element: "Study 1", text: "1.8" } });
    expect(sendAnalysisChatMessage).toHaveBeenCalledWith({
      topicId: "t1",
      analysisSpecId: "as1",
      text: "Explain this: “1.8”",
      about: { analysisId: "", step: "", ref: "", quote: "1.8" },
    });
  });
});
