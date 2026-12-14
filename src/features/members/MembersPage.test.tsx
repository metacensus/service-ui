import { formatDate } from "@/lib/date";
import { Prop_Type, Vote_Position } from "@metacensus/library-api";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  members: {} as Record<string, unknown>,
  admissions: {} as Record<string, unknown>,
}));
vi.mock("./hooks", () => ({
  useTopicMembers: () => state.members,
  useAdmissions: () => state.admissions,
  useUsers: () => ({
    data: [
      { id: "u1", name: "Ada", email: "ada@example.org", country: "GB" },
      { id: "u3", name: "Cy", email: "cy@example.org", country: "FR" },
    ],
  }),
}));
vi.mock("@/hooks/useProps", () => ({
  useTopicVotes: () => ({
    data: [{ topicId: "t1", propId: "p1", userId: "u1", position: Vote_Position.For, explanation: "", citations: [] }],
  }),
}));

import { MembersPage } from "./MembersPage";

const render = () => renderToStaticMarkup(<MembersPage topicId="t1" />);
const admission = {
  id: "p1",
  topicId: "t1",
  type: Prop_Type.UserAdmit,
  description: "Cy screens papers.",
  target: { userId: "u3" },
  authorId: "u1",
  recorded: "2026-03-05T00:00:00Z",
};

describe("MembersPage", () => {
  beforeEach(() => {
    state.members = {
      isPending: false,
      isError: false,
      refetch: vi.fn(),
      members: [
        { id: "u1", joined: "2026-03-04T00:00:00Z", user: { id: "u1", name: "Ada", email: "ada@example.org", country: "GB" } },
        { id: "u2" },
      ],
    };
    state.admissions = {
      pending: [admission],
      members: [{ id: "u1" }, { id: "u2" }],
      isPending: false,
      isError: false,
      refetch: vi.fn(),
      self: "u1",
      standing: "member",
    };
  });

  it("lists each member's name and joined date, naming one whose user failed by its id, and never an email", () => {
    const markup = render();
    for (const text of ["Ada", formatDate("2026-03-04T00:00:00Z"), "u2"]) expect(markup).toContain(text);
    expect(markup).not.toMatch(/@example\.org|Email/);
  });

  it("lists a pending admission by the user it names and its author, with its votes", () => {
    const markup = render();
    for (const text of ["Cy", "Cy screens papers.", formatDate("2026-03-05T00:00:00Z"), "1 for, 0 against", "Admit"])
      expect(markup).toContain(text);
  });

  it("lets a member propose an admission", () => {
    expect(render()).toContain("Propose an admission");
  });

  it("offers a non-member neither a proposal nor a vote", () => {
    state.admissions = { ...state.admissions, standing: "outside" };
    const markup = render();
    expect(markup).not.toContain("Propose an admission");
    expect(markup).not.toContain("Your vote");
  });

  it("offers a retry when the members did not load", () => {
    state.members = { isPending: false, isError: true, members: undefined, refetch: vi.fn() };
    expect(render()).toContain("Try again");
  });
});
