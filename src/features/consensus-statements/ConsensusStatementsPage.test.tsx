import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ members: [] as { id: string }[] }));
vi.mock("@/features/members", () => ({
  isMember: (members: { id: string }[], id: string) => members.some((m) => m.id === id),
  useTopicMembers: () => ({ members: state.members }),
  useUsers: () => ({ data: [] }),
}));
vi.mock("@/hooks/useGetUserId", () => ({ useGetUserId: () => ({ userId: "u1" }) }));
vi.mock("@/hooks/useTopics", () => ({ useTopic: () => ({ data: { name: "Sleep" } }) }));
vi.mock("@/hooks/useProps", () => ({
  useProps: () => ({ isPending: false, isError: false, data: [] }),
  useTopicVotes: () => ({ data: [] }),
}));
vi.mock("./ProposeStatementDialog", () => ({ ProposeStatementDialog: () => null }));

import { ConsensusStatementsPage } from "./ConsensusStatementsPage";

const render = () => renderToStaticMarkup(<ConsensusStatementsPage topicId="t1" />);

describe("ConsensusStatementsPage", () => {
  beforeEach(() => {
    state.members = [];
  });

  it("offers Propose a statement to a member", () => {
    state.members = [{ id: "u1" }];
    expect(render()).toContain("Propose a statement</button>");
  });

  it("offers no proposing to a non-member", () => {
    const markup = render();
    expect(markup).not.toContain("Propose a statement</button>");
    expect(markup).toContain("The topic&#x27;s members propose statements to vote on.");
  });
});
