import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

const { listMembers, getMember, getUser } = vi.hoisted(() => ({
  listMembers: vi.fn(),
  getMember: vi.fn(),
  getUser: vi.fn(),
}));
vi.mock("@/lib/apiClient", () => ({ apiClient: { listMembers, getMember, getUser } }));

import { membersQuery } from "./useTopics";

describe("membersQuery", () => {
  it("names each member from its user", async () => {
    listMembers.mockResolvedValue([
      { id: "user:a", joined: "2026-01-01T00:00:00Z" },
      { id: "user:b" },
    ]);
    getUser.mockImplementation(async ({ userId }: { userId: string }) => ({
      id: userId,
      name: userId === "user:a" ? "Ada" : "Ben",
    }));

    const members = await new QueryClient().fetchQuery(membersQuery("topic:1"));

    expect(listMembers).toHaveBeenCalledWith({ topicId: "topic:1" });
    expect(members).toEqual([
      { id: "user:a", joined: "2026-01-01T00:00:00Z", name: "Ada" },
      { id: "user:b", name: "Ben" },
    ]);
  });

  it("keeps the roster when one profile fails", async () => {
    const member = { id: "user:b", joined: "2026-01-01T00:00:00Z" };
    listMembers.mockResolvedValueOnce([{ id: "user:a" }, member]);
    getUser.mockResolvedValueOnce({ name: "Ada" }).mockRejectedValueOnce(new Error("offline"));

    await expect(new QueryClient().fetchQuery(membersQuery("topic:1"))).resolves.toEqual([
      { id: "user:a", name: "Ada" },
      { ...member, name: "Name unavailable" },
    ]);
  });

  it("keeps a roster failure distinct from an empty topic", async () => {
    listMembers.mockRejectedValueOnce(new Error("unavailable"));
    await expect(new QueryClient().fetchQuery(membersQuery("topic:1"))).rejects.toThrow("unavailable");
  });

  it("fetches one membership without overwriting the topic roster", async () => {
    const client = new QueryClient();
    const roster = membersQuery("topic:1");
    client.setQueryData(roster.queryKey, []);
    getMember.mockResolvedValueOnce({ id: "user:a" });
    getUser.mockResolvedValueOnce({ name: "Ada" });

    const result = await client.fetchQuery(membersQuery("topic:1", "user:a"));
    expect(getMember).toHaveBeenCalledWith({ topicId: "topic:1", userId: "user:a" });
    expect(result).toEqual([{ id: "user:a", name: "Ada" }]);
    expect(client.getQueryData(roster.queryKey)).toEqual([]);
  });
});
