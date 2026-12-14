import { Identifier_Scheme, Prop_Type, type Publication } from "@metacensus/library-api";
import { ToastProvider } from "@metacensus/library-ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { listPapers, looked } = vi.hoisted(() => ({
  listPapers: vi.fn(),
  looked: { publication: undefined as Publication | undefined },
}));
vi.mock("@/lib/apiClient", () => ({ apiClient: { listPapers } }));
vi.mock("@/hooks/useTopics", () => ({ useTopic: () => ({ data: { name: "Sleep" } }) }));
vi.mock("@/components/forms/CreateProtocol/BulkImportPapers", () => ({ BulkImportPapers: () => null }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));
// A server render runs no submit, so a lookup's answer is set on the mutation's result.
vi.mock("@tanstack/react-query", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-query")>();
  return {
    ...actual,
    useMutation: ((options) => {
      const result = actual.useMutation(options);
      return looked.publication ? { ...result, data: looked.publication } : result;
    }) as typeof actual.useMutation,
  };
});

import { canSignQuery } from "@/hooks/useCanSign";
import appQueryClient from "@/lib/queryClient";
import { papersQuery } from "../data/papers";
import { paperScreeningQuery, screeningQuery } from "../data/screening";
import { AddPaperForm } from "./AddPaper";
import { Papers } from "./Papers";
import { Screening } from "./Screening";

const publication = (id: string, title: string): Publication => ({
  id,
  identifiers: [
    { scheme: Identifier_Scheme.Doi, value: `10.1/${id}` },
    { scheme: Identifier_Scheme.Pmid, value: "31452104" },
  ],
  title,
  journal: "J Sleep",
  published: "2021 Mar 4",
  abstract: "What the trial found.",
  authors: [{ family: "Smith", given: "Jane", literal: "", orcid: "" }],
});

const render = (queryClient: QueryClient, node: ReactNode) =>
  renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>{node}</ToastProvider>
    </QueryClientProvider>
  );

describe("the papers list", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    looked.publication = undefined;
  });

  it("reads each paper's publication from the paper, and leaves out a removed one", async () => {
    listPapers.mockResolvedValue([
      { id: "p1", topicId: "t1", publicationId: "b1", publication: publication("b1", "Cannabis and sleep") },
      { id: "p2", recorded: "2026-03-01T00:00:00Z", removal: {} },
    ]);

    const rows = await papersQuery("t1").queryFn!({} as never);

    expect(rows.map((row) => row.publication.title)).toEqual(["Cannabis and sleep"]);
  });

  it("shows each paper's publication and its stage", () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(papersQuery("t1").queryKey, [
      { id: "p1", topicId: "t1", publicationId: "b1", recorded: "2026-03-01T00:00:00Z", publication: publication("b1", "Cannabis and sleep") },
    ]);
    queryClient.setQueryData(screeningQuery("t1").queryKey, []);

    const markup = render(queryClient, <Papers topicId="t1" />);

    expect(markup).toContain("Cannabis and sleep");
    expect(markup).toContain("Jane Smith");
    expect(markup).toContain("DOI 10.1/b1 · PMID 31452104");
    expect(markup).toContain("Abstracts Gathered");
  });

  it("shows a paper's stage from its screening props", () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(papersQuery("t1").queryKey, [
      { id: "p1", topicId: "t1", publicationId: "b1", publication: publication("b1", "Screened") },
      { id: "p2", topicId: "t1", publicationId: "b2", publication: publication("b2", "Not screened") },
    ]);
    queryClient.setQueryData(screeningQuery("t1").queryKey, [
      { id: "s1", topicId: "t1", type: Prop_Type.PaperScreen, description: "", authorId: "u1", subject: { paperId: "p1" } },
      { id: "s2", topicId: "t1", type: Prop_Type.PaperEligible, description: "", authorId: "u1", subject: { paperId: "p9" } },
    ]);

    const rows = render(queryClient, <Papers topicId="t1" />)
      .split("<tbody")[1]
      .split("<tr")
      .slice(1);

    expect(rows.find((row) => row.includes(">Screened<"))).toContain(">Screening<");
    expect(rows.find((row) => row.includes(">Not screened<"))).toContain(">Abstracts Gathered<");
  });

  it("says when the topic has no papers", () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(papersQuery("t1").queryKey, []);

    expect(render(queryClient, <Papers topicId="t1" />)).toContain("No papers yet");
  });
});

describe("add paper", () => {
  it("shows the looked-up publication and offers to add it", () => {
    looked.publication = publication("b2", "Looked-up work");

    const markup = render(new QueryClient(), <AddPaperForm topicId="t1" onDone={() => {}} />);

    expect(markup).toContain("Looked-up work");
    expect(markup).toContain("DOI 10.1/b2 · PMID 31452104");
    expect(markup).toContain("What the trial found.");
    expect(markup).toContain("Optional. One PDF, at most 32 MiB");
    expect(markup).toContain("Add to topic");
  });

  it.each([
    ["can't sign", false, true],
    ["can sign", true, false],
    ["is still being read", undefined, false],
  ])("holds Add to topic back only on a device that can't sign: %s", (_, canSign, disabled) => {
    looked.publication = publication("b2", "Looked-up work");
    appQueryClient.clear();
    if (canSign !== undefined) appQueryClient.setQueryData(canSignQuery.queryKey, canSign);

    const markup = render(new QueryClient(), <AddPaperForm topicId="t1" onDone={() => {}} />);
    const button = markup.split("<button").find((tag) => tag.split("</button>")[0].includes("Add to topic"));

    expect(button?.slice(0, button.indexOf(">")).includes('aria-disabled="true"')).toBe(disabled);
  });
});

describe("screening", () => {
  const paper = { id: "p1", topicId: "t1", publicationId: "b1", publication: publication("b1", "Cannabis and sleep") };

  it("lists the paper's screening props with their votes, and proposes one in its title's words", () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(paperScreeningQuery("t1", "p1").queryKey, [
      { id: "s1", topicId: "t1", type: Prop_Type.PaperScreen, description: "It fits.", authorId: "u1", subject: { paperId: "p1" } },
    ]);

    const markup = render(queryClient, <Screening topicId="t1" paper={paper} />);

    expect(markup).toContain("Title and abstract");
    expect(markup).toContain("It fits.");
    expect(markup).toContain(">Vote<");
    expect(markup).toContain("&quot;Cannabis and sleep&quot; meets the topic&#x27;s criteria on its title and abstract.");
    expect(markup).toContain("Propose");
  });

  it("says when the paper is not screened yet", () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(paperScreeningQuery("t1", "p1").queryKey, []);

    expect(render(queryClient, <Screening topicId="t1" paper={paper} />)).toContain("Not screened yet");
  });
});
