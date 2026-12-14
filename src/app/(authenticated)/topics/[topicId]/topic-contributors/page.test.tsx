import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ result: {} as Record<string, unknown> }));
vi.mock("@/features/members", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/members")>()),
  useTopicMembers: () => state.result,
}));

import { formatDate } from "@/lib/date";
import TopicContributors from "./page";

const render = () => renderToStaticMarkup(<TopicContributors params={{ topicId: "t1" }} />);

describe("TopicContributors", () => {
  beforeEach(() => {
    state.result = {
      isPending: false,
      isError: false,
      refetch: vi.fn(),
      members: [
        {
          id: "u1",
          joined: "2026-03-04T00:00:00Z",
          user: { id: "u1", name: "Ada", email: "ada@example.org", country: "GB" },
        },
        { id: "u2" },
      ],
    };
  });

  it("lists each member's name and joined date, naming one whose user failed by its id, and never an email", () => {
    const markup = render();
    for (const text of ["Ada", formatDate("2026-03-04T00:00:00Z"), "u2"]) expect(markup).toContain(text);
    expect(markup).not.toMatch(/@example\.org|Email/);
  });

  it("offers a retry when the members did not load", () => {
    state.result = { isPending: false, isError: true, members: undefined, refetch: vi.fn() };
    expect(render()).toContain("Try again");
  });
});
