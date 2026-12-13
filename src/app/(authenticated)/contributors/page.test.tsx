import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ users: {} as Record<string, unknown> }));
vi.mock("@/features/members", () => ({ useUsers: () => state.users }));

import Contributors from "./page";

const ada = { id: "u1", name: "Ada", email: "ada@example.org", country: "GB" };

describe("Contributors", () => {
  beforeEach(() => {
    state.users = { isPending: false, isError: false, data: [ada], refetch: vi.fn() };
  });

  it("lists each user's name, email and country", () => {
    const markup = renderToStaticMarkup(<Contributors />);
    expect(markup).toContain("Contributors");
    for (const text of ["Ada", "ada@example.org", "GB"]) expect(markup).toContain(text);
  });

  it("offers a retry when the users did not load", () => {
    state.users = { isPending: false, isError: true, data: undefined, refetch: vi.fn() };
    const markup = renderToStaticMarkup(<Contributors />);
    expect(markup).toContain("did not load");
    expect(markup).toContain("Try again");
  });

  it("says when there are no users", () => {
    state.users = { isPending: false, isError: false, data: [], refetch: vi.fn() };
    expect(renderToStaticMarkup(<Contributors />)).toContain("No contributors yet.");
  });
});
