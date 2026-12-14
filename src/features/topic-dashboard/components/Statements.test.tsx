import { Prop_Type, type PropRecord } from "@metacensus/library-api";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { failed, loaded, pending } from "../queryFixtures";
import Statements from "./Statements";

vi.mock("@/lib/routerLink", async () => (await import("../queryFixtures")).routerLinkStub());
vi.mock("@/hooks/useProps", async () => {
  const { loaded } = await import("../queryFixtures");
  return { useVotes: () => loaded([{ position: "Against" }]) };
});

const statement: PropRecord = { id: "s1", authorId: "u1", type: Prop_Type.Statement, recorded: "", topicId: "t1", description: "Dose matters" };
const render = (query = loaded([statement])) => renderToStaticMarkup(<Statements topicId="t1" propsQuery={query} />);

describe("Statements", () => {
  it("is loading while the props are pending", () => {
    expect(render(pending())).toContain("Loading the statements");
  });

  it("offers a retry when the props fail", () => {
    const html = render(failed());
    expect(html).toContain("Could not load the consensus statements.");
    expect(html).toContain("Try again");
  });

  it("says when there are no statements", () => {
    expect(render(loaded([]))).toContain("No consensus statements have been made");
  });

  it("shows each statement with its tally, and no outcome", () => {
    const html = render();
    expect(html).toContain("Dose matters");
    expect(html).toContain("1 against");
    expect(html).not.toMatch(/passed|failed/i);
    expect(html).toContain('href="/topics/t1/topic-consensus-statements"');
  });
});
