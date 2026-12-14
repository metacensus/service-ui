import { Prop_Type, type PropRecord } from "@metacensus/library-api";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Paper } from "../../../../types/Paper";
import { failed, loaded, pending } from "../queryFixtures";
import ActionItems from "./ActionItems";

vi.mock("@/lib/routerLink", async () => (await import("../queryFixtures")).routerLinkStub());

const statement: PropRecord = { id: "s1", authorId: "u1", type: Prop_Type.Statement, recorded: "", topicId: "t1", description: "Dose matters" };
const render = (props = loaded([statement]), myVotes = loaded<string[]>([]), papers = loaded<Paper[]>([])) =>
  renderToStaticMarkup(
    <ActionItems topicId="t1" userId="7" propsQuery={props} myVotesQuery={myVotes} papersQuery={papers} />
  );

describe("ActionItems", () => {
  it("is loading while a read is pending", () => {
    expect(render(loaded([statement]), pending())).toContain("Loading your action items");
  });

  it("offers a retry when a read fails", () => {
    const html = render(failed());
    expect(html).toContain("Could not load your action items.");
    expect(html).toContain("Try again");
  });

  it("is caught up with nothing to act on", () => {
    expect(render(loaded([statement]), loaded(["s1"]))).toContain("You&#x27;re all caught up");
  });

  it("links each item under its category", () => {
    const html = render();
    expect(html).toContain("<h3");
    expect(html).toContain("Vote on consensus statements (1)");
    expect(html).toContain('href="/topics/t1/topic-consensus-statements"');
    expect(html).toContain("Dose matters");
  });
});
