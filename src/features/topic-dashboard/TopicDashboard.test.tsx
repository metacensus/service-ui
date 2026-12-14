import { papersQuery } from "@/features/papers/data/papers";
import { screeningQuery } from "@/features/papers/data/screening";
import { topicVotesQuery } from "@/hooks/useProps";
import { Prop_Type } from "@metacensus/library-api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import TopicDashboard from "./TopicDashboard";

vi.mock("@/lib/routerLink", async () => (await import("./queryFixtures")).routerLinkStub());
vi.mock("@/hooks/useGetUserId", async () => {
  const { loaded } = await import("./queryFixtures");
  return { useSelf: () => loaded({ id: "7" }) };
});
vi.mock("@/hooks/useTopics", async () => {
  const { loaded } = await import("./queryFixtures");
  return { useTopic: () => loaded({ id: "t1", name: "Creatine" }) };
});
vi.mock("@/features/members", async (importOriginal) => {
  const { loaded } = await import("./queryFixtures");
  const member = { id: "7", user: { name: "Sophia Taylor" } };
  return {
    ...(await importOriginal<typeof import("@/features/members")>()),
    useTopicMembers: () => ({ ...loaded([member]), members: [member] }),
  };
});
vi.mock("@/hooks/useProps", async (importOriginal) => {
  const { loaded } = await import("./queryFixtures");
  const prop = (id: string, type: Prop_Type) => ({ id, type, recorded: "", topicId: "t1", description: `${id} text` });
  return {
    ...(await importOriginal<typeof import("@/hooks/useProps")>()),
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
    useExtraction: () => ({ runId: null, summary: null, isPending: false, isError: false, refetch: async () => {} }),
  };
});

describe("TopicDashboard", () => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(papersQuery("t1").queryKey, [
    { id: "p1", topicId: "t1", publicationId: "pub1", recorded: "", publication: { id: "pub1", identifiers: [], title: "A trial of creatine", journal: "", published: "", abstract: "", authors: [] } },
  ]);
  queryClient.setQueryData(screeningQuery("t1").queryKey, [
    { id: "ta1", authorId: "u1", type: Prop_Type.PaperScreen, recorded: "", topicId: "t1", description: "", subject: { paperId: "p1" } },
  ]);
  queryClient.setQueryData(topicVotesQuery("t1", "7").queryKey, []);
  const html = renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <TopicDashboard topicId="t1" />
    </QueryClientProvider>
  );

  it("puts the action items first", () => {
    expect(html.indexOf("Action items")).toBeGreaterThan(-1);
    expect(html.indexOf("Action items")).toBeLessThan(html.indexOf("Scientific question"));
  });

  it("shows every card", () => {
    for (const title of ["Protocol", "Papers", "Paper extraction", "Analysis and results", "Consensus statements", "Group members"])
      expect(html).toContain(title);
    expect(html).toContain("Sophia Taylor");
  });

  it("reads the papers and their screening into the action items and the papers count", () => {
    expect(html).toContain("Title and abstract: A trial of creatine");
    expect(html).toMatch(/Title and abstract<\/dt><dd[^>]*>1</);
  });

  it("shows no scope and no vote outcome", () => {
    expect(html).not.toMatch(/Investigational approach|Systematic review|Meta-analysis|Targeted guideline revision/);
    expect(html).not.toMatch(/passed|failed|locked/i);
  });
});
