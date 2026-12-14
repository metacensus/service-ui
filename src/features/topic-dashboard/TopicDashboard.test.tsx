import { papersQuery } from "@/features/papers/data/papers";
import { screeningQuery } from "@/features/papers/data/screening";
import { topicVotesQuery } from "@/hooks/useProps";
import { Prop_Type, Vote_Position } from "@metacensus/library-api";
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
  const paper = (id: string, title: string) => ({
    id,
    topicId: "t1",
    publicationId: `pub-${id}`,
    recorded: "",
    publication: { id: `pub-${id}`, identifiers: [], title, journal: "", published: "", abstract: "", authors: [] },
  });
  const screen = (id: string, paperId: string) =>
    ({ id, authorId: "u1", type: Prop_Type.PaperScreen, recorded: "", topicId: "t1", description: "", subject: { paperId } });
  // One paper with no proposal, one proposed, and one proposed and voted on.
  queryClient.setQueryData(papersQuery("t1").queryKey, [
    paper("p1", "A trial of creatine"),
    paper("p2", "A cohort of sleepers"),
    paper("p3", "A review of doses"),
  ]);
  queryClient.setQueryData(screeningQuery("t1").queryKey, [screen("ta1", "p1"), screen("ta3", "p3")]);
  queryClient.setQueryData(topicVotesQuery("t1", "7").queryKey, [
    { topicId: "t1", propId: "ta3", userId: "7", position: Vote_Position.For, explanation: "", citations: [] },
  ]);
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

  it("reads the papers and their screening into the action items and the papers count, a vote moving no paper on", () => {
    expect(html).toContain("Title and abstract: A trial of creatine");
    expect(html).not.toContain("Title and abstract: A review of doses");
    expect(html).toMatch(/No screening proposed<\/dt><dd[^>]*>1</);
    expect(html).toMatch(/Title and abstract proposed<\/dt><dd[^>]*>2</);
    expect(html).toMatch(/Full text proposed<\/dt><dd[^>]*>0</);
    expect(html).not.toMatch(/Abstracts Gathered|Eligibility|Adjudicated/);
  });

  it("shows no scope and no vote outcome", () => {
    expect(html).not.toMatch(/Investigational approach|Systematic review|Meta-analysis|Targeted guideline revision/);
    expect(html).not.toMatch(/passed|failed|locked/i);
  });
});
