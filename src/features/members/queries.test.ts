import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ getUser: vi.fn() }));
vi.mock("@/lib/apiClient", () => ({ apiClient: api }));

import { joinMembers, memberName, userQuery } from "./queries";

const ada = { id: "u1", name: "Ada", email: "ada@example.org", country: "GB" };

describe("joinMembers", () => {
  it("pairs each member with the user at its position", () => {
    const joined = joinMembers(
      [{ id: "u1" }, { id: "u2" }],
      [{ data: ada }, { data: { ...ada, id: "u2", name: "Bo" } }]
    );
    expect(joined.map(memberName)).toEqual(["Ada", "Bo"]);
  });

  it("keeps a member whose user has not loaded, named by its id", () => {
    const joined = joinMembers([{ id: "u1" }, { id: "u2" }], [{ data: ada }, {}]);
    expect(joined.map(memberName)).toEqual(["Ada", "u2"]);
  });

  it("names a member whose user has no name by its id", () => {
    const joined = joinMembers([{ id: "u1" }], [{ data: { ...ada, name: "" } }]);
    expect(joined.map(memberName)).toEqual(["u1"]);
  });

  it("names a member whose user is loading with a placeholder", () => {
    const joined = joinMembers([{ id: "u1" }], [{ isPending: true }]);
    expect(joined.map(memberName)).toEqual(["Loading…"]);
  });
});

describe("userQuery", () => {
  beforeEach(() => {
    api.getUser.mockReset();
  });

  it("fails for one user and not the others", async () => {
    api.getUser.mockImplementation((req: { userId: string }) =>
      req.userId === "u2" ? Promise.reject(new Error("gone")) : Promise.resolve(ada)
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const results = await Promise.allSettled(
      ["u1", "u2", "u3"].map((id) => client.fetchQuery(userQuery(id)))
    );
    expect(results.map((r) => r.status)).toEqual(["fulfilled", "rejected", "fulfilled"]);
    expect(client.getQueryState(userQuery("u2").queryKey)?.status).toBe("error");
    expect(client.getQueryData(userQuery("u3").queryKey)).toEqual(ada);
  });
});
