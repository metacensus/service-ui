import type { PaperRow } from "@/features/papers/data/papers";
import { Prop_Type, Vote_Position, type PropRecord, type VoteRecord } from "@metacensus/library-api";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { failed, loaded, pending } from "../queryFixtures";
import ActionItems from "./ActionItems";

vi.mock("@/lib/routerLink", async () => (await import("../queryFixtures")).routerLinkStub());

const statement: PropRecord = { id: "s1", authorId: "u1", type: Prop_Type.Statement, recorded: "", topicId: "t1", description: "Dose matters" };
const screen: PropRecord = { id: "ta1", authorId: "u1", type: Prop_Type.PaperScreen, recorded: "", topicId: "t1", description: "", subject: { paperId: "p1" } };
const paper = { id: "p1", topicId: "t1", publicationId: "pub1", recorded: "", publication: { id: "pub1", title: "A trial of creatine" } } as PaperRow;
const voteOn = (propId: string) => ({ propId, topicId: "t1", userId: "7", position: Vote_Position.For }) as VoteRecord;

const render = (
  props = loaded([statement]),
  myVotes = loaded<VoteRecord[]>([]),
  papers = loaded<PaperRow[]>([]),
  screening = loaded<PropRecord[]>([])
) =>
  renderToStaticMarkup(
    <ActionItems topicId="t1" userId="7" propsQuery={props} myVotesQuery={myVotes} papersQuery={papers} screeningQuery={screening} />
  );

describe("ActionItems", () => {
  it("is loading while a read is pending", () => {
    expect(render(loaded([statement]), pending())).toContain("Loading your action items");
    expect(render(loaded([statement]), loaded([]), loaded([]), pending())).toContain("Loading your action items");
  });

  it("offers a retry when a read fails", () => {
    for (const html of [render(failed()), render(loaded([statement]), loaded([]), failed())]) {
      expect(html).toContain("Could not load your action items.");
      expect(html).toContain("Try again");
    }
  });

  it("is caught up with nothing to act on", () => {
    expect(render(loaded([statement]), loaded([voteOn("s1")]))).toContain("You&#x27;re all caught up");
  });

  it("links each item under its category", () => {
    const html = render(loaded([statement]), loaded([]), loaded([paper]), loaded([screen]));
    expect(html).toContain("<h3");
    expect(html).toContain("Vote on consensus statements (1)");
    expect(html).toContain('href="/topics/t1/topic-consensus-statements"');
    expect(html).toContain("Dose matters");
    expect(html).toContain("Screen papers (1)");
    expect(html).toContain('href="/topics/t1/topic-papers/p1"');
    expect(html).toContain("Title and abstract: A trial of creatine");
  });
});
