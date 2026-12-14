import { Prop_Type } from "@metacensus/library-api";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import TopicDashboard from "./TopicDashboard";

vi.mock("@/lib/routerLink", async () => (await import("./queryFixtures")).routerLinkStub());
vi.mock("@/hooks/useGetUserId", () => ({ useGetUserId: () => ({ userId: "7" }) }));
vi.mock("@/hooks/useTopics", async () => {
  const { loaded } = await import("./queryFixtures");
  return { useTopic: () => loaded({ id: "t1", name: "Creatine" }) };
});
vi.mock("@/features/members", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/members")>()),
  useTopicMembers: () => ({ members: [{ id: "user:7", user: { name: "Sophia Taylor" } }] }),
}));
vi.mock("@/hooks/useProps", async () => {
  const { loaded } = await import("./queryFixtures");
  const prop = (id: string, type: Prop_Type) => ({ id, type, recorded: "", topicId: "t1", description: `${id} text` });
  return {
    useProps: () => loaded([prop("q", Prop_Type.TopicQuestion), prop("s1", Prop_Type.Statement)]),
    useVotes: () => loaded([{ position: "For" }]),
  };
});
vi.mock("@/features/protocol", async (importOriginal) => {
  const { loaded } = await import("./queryFixtures");
  return { ...(await importOriginal<object>()), useProtocol: () => loaded({ id: "prtc:1", topicId: "t1", sections: [{ sectionId: "psec:1", title: "PICO", elements: [] }] }) };
});
vi.mock("./data/reads", async () => {
  const { loaded } = await import("./queryFixtures");
  return {
    usePapers: () => loaded([{ id: 1, title: "Paper 1", status: "Pending Review" }]),
    useMyVotes: () => loaded([]),
    useExtraction: () => ({ runId: null, summary: null, isPending: false, isError: false, refetch: async () => {} }),
  };
});

describe("TopicDashboard", () => {
  const html = renderToStaticMarkup(<TopicDashboard topicId="t1" />);

  it("puts the action items first", () => {
    expect(html.indexOf("Action items")).toBeGreaterThan(-1);
    expect(html.indexOf("Action items")).toBeLessThan(html.indexOf("Scientific question"));
  });

  it("shows every card", () => {
    for (const title of ["Protocol", "Papers", "Paper extraction", "Analysis and results", "Consensus statements", "Group members"])
      expect(html).toContain(title);
    expect(html).toContain("Sophia Taylor");
  });

  it("shows no scope and no vote outcome", () => {
    expect(html).not.toMatch(/Investigational approach|Systematic review|Meta-analysis|Targeted guideline revision/);
    expect(html).not.toMatch(/passed|failed|locked/i);
  });
});
