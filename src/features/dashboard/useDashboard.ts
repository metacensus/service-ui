import { useQueries, useQuery, queryOptions } from "@tanstack/react-query";
import { propsQuery } from "@/hooks/useProps";
import { topicsQuery } from "@/hooks/useTopics";
import { useSelf } from "@/hooks/useGetUserId";
import { apiClient } from "@/lib/apiClient";
import { get } from "@/lib/indexdb";
import { membershipOf, recentTopics, type TopicRow } from "./model";
import type { DashboardState } from "./DashboardView";

const memberListQuery = (topicId: string) =>
  queryOptions({
    queryKey: ["topic-member-list", topicId],
    queryFn: () => apiClient.listMembers({ topicId }),
  });

const recentQuery = queryOptions({
  queryKey: ["recently-viewed-topics"],
  queryFn: async () => (await get<string[]>("recentlyViewedTopics")) ?? [],
});

export function useDashboard(): { state: DashboardState; retry: () => void } {
  const self = useSelf();
  const topics = useQuery(topicsQuery);
  const recent = useQuery(recentQuery);
  const selfId = self.data?.id;
  const topicList = topics.data ?? [];

  const memberLists = useQueries({
    queries: topicList.map((topic) => memberListQuery(topic.id)),
  });
  const mine = topicList.flatMap((topic, i) => {
    const membership = selfId ? membershipOf(memberLists[i]?.data ?? [], selfId) : undefined;
    return membership ? [{ topic, joined: membership.joined ?? "" }] : [];
  });
  const propLists = useQueries({
    queries: mine.map(({ topic }) => propsQuery(topic.id)),
  });

  const rows: TopicRow[] = mine.map(({ topic, joined }, i) => ({
    id: topic.id,
    name: topic.name,
    joined,
    props: propLists[i]?.data?.length,
  }));

  const failed = [self, topics, ...memberLists].filter((query) => query.isError);
  const pending = self.isPending || topics.isPending || memberLists.some((query) => query.isPending);

  const retry = () => {
    for (const query of failed) void query.refetch();
  };

  const state: DashboardState = failed.length
    ? { kind: "error" }
    : pending
      ? { kind: "loading" }
      : {
          kind: "ready",
          name: self.data?.name ?? "",
          rows,
          recent: recentTopics(recent.data, topicList),
        };
  return { state, retry };
}
