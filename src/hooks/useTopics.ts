import { apiClient } from "@/lib/apiClient";
import { queryOptions, useQuery } from "@tanstack/react-query";
import type { Member } from "@metacensus/api";
import type { Topic } from "../../types/Topic";

export const topicsQuery = queryOptions({
  queryKey: ["topics"],
  queryFn: (): Promise<Topic[]> => apiClient.listTopics({}),
});

export const useTopics = () => useQuery(topicsQuery);

export const topicQuery = (topicId: string) =>
  queryOptions({
    queryKey: [`topic-details-${topicId}`],
    queryFn: (): Promise<Topic> => apiClient.getTopic({ topicId }),
  });

export const useTopic = (topicId: string) => useQuery(topicQuery(topicId));

export type NamedMember = Member & { name: string };

async function nameMember(member: Member): Promise<NamedMember> {
  try {
    const { name } = await apiClient.getUser({ userId: member.id });
    return { ...member, name };
  } catch {
    return { ...member, name: "Name unavailable" };
  }
}

export const membersQuery = (topicId: string, userId?: string) =>
  queryOptions({
    queryKey: userId === undefined ? ["members", topicId] : ["members", topicId, userId],
    queryFn: async () => {
      const members = userId === undefined
        ? await apiClient.listMembers({ topicId })
        : [await apiClient.getMember({ topicId, userId })];
      return Promise.all(members.map(nameMember));
    },
  });

export const useMembers = (topicId: string, userId?: string) =>
  useQuery(membersQuery(topicId, userId));
