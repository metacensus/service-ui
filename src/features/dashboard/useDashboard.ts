import { useQueries, useQuery, queryOptions } from "@tanstack/react-query";
import { propsQuery } from "@/hooks/useProps";
import { topicsQuery } from "@/hooks/useTopics";
import { useSelf } from "@/hooks/useGetUserId";
import { get } from "@/lib/indexdb";
import { recentTopics, type TopicRow } from "./model";
import type { DashboardState } from "./DashboardView";

const recentQuery = queryOptions({
  queryKey: ["recently-viewed-topics"],
  queryFn: async () => (await get<string[]>("recentlyViewedTopics")) ?? [],
});

export function useDashboard(): { state: DashboardState; retry: () => void } {
  const self = useSelf();
  const topics = useQuery(topicsQuery);
  const recent = useQuery(recentQuery);
  const topicList = topics.data ?? [];

  const propLists = useQueries({
    queries: topicList.map((topic) => propsQuery(topic.id)),
  });

  const rows: TopicRow[] = topicList.map((topic, i) => ({
    id: topic.id,
    name: topic.name,
    props: propLists[i]?.data?.length,
  }));

  const queries = [self, topics, ...propLists];
  const failed = queries.filter((query) => query.isError);
  const pending = self.isPending || topics.isPending;

  const retry = () => {
    for (const query of failed) void query.refetch();
  };

  const state: DashboardState = failed.length
    ? { kind: "error" }
    : pending
      ? { kind: "loading" }
      : {
          kind: "ready",
          name: self.data?.name,
          rows,
          recent: recentTopics(recent.data, topicList),
        };
  return { state, retry };
}
