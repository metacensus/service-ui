import { createMemoryHistory } from "@tanstack/react-router";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/apiClient";
import queryClient from "@/lib/queryClient";
import { router } from "@/router";
import TopicContributors from "./page";

vi.mock("@/hooks/useTopics", async (original) => ({
  ...(await original<typeof import("@/hooks/useTopics")>()),
  useMembers: () => ({ isError: true }),
}));

afterEach(() => {
  vi.restoreAllMocks();
  queryClient.clear();
});

it("loads the tab title with the decoded topic ID instead of listing topics", async () => {
  vi.spyOn(apiClient, "resume").mockResolvedValue(true);
  const list = vi.spyOn(apiClient, "listTopics").mockResolvedValue([]);
  const get = vi.spyOn(apiClient, "getTopic").mockResolvedValue({
    id: "topic:a", name: "Screening", description: "", recorded: "2026-01-01T00:00:00Z",
  });
  const history = createMemoryHistory({ initialEntries: ["/topics/topic%3Aa/topic-contributors"] });
  router.update({ ...router.options, history });
  await router.load();

  expect(get).toHaveBeenCalledWith({ topicId: "topic:a" });
  expect(list).not.toHaveBeenCalled();
  expect(router.state.matches.map((match) => match.loaderData)).toContainEqual({ topicName: "Screening" });
});

it("reports failure instead of rendering a blank contributors table", () => {
  const html = renderToStaticMarkup(<TopicContributors params={{ topicId: "topic:a" }} />);
  expect(html).toContain("Could not load contributors");
  expect(html).not.toContain("<table");
});
