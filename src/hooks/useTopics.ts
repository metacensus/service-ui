import { apiClient } from "@/lib/apiClient";
import { queryOptions, useQuery } from "@tanstack/react-query";
import type { Member } from "@metacensus/library-api";
import type { Topic } from "../../types/Topic";

export const topicsQuery = queryOptions({
  queryKey: ["topics"],
  queryFn: (): Promise<Topic[]> => apiClient.listTopics({}),
});

/** The topics `memberId` belongs to. */
export const memberTopicsQuery = (memberId: string | undefined) =>
  queryOptions({
    queryKey: ["topics", "member", memberId],
    queryFn: (): Promise<Topic[]> => apiClient.listTopics({ memberId }),
    enabled: !!memberId,
  });

/** When `userId` joined the topic. */
export const memberQuery = (topicId: string, userId: string | undefined) =>
  queryOptions({
    queryKey: ["member", topicId, userId],
    queryFn: () => apiClient.getMember({ topicId, userId: userId! }),
    enabled: !!userId,
  });

export const useTopics = () => useQuery(topicsQuery);

export const useTopic = (topicId: string) =>
  useQuery({
    queryKey: [`topic-details-${topicId}`],
    queryFn: (): Promise<Topic> => apiClient.getTopic({ topicId }),
  });

export type NamedMember = Member & { name: string };

export const membersQuery = (topicId: string) =>
  queryOptions({
    queryKey: ["members", topicId],
    queryFn: async (): Promise<NamedMember[]> => {
      const members = await apiClient.listMembers({ topicId });
      return Promise.all(
        members.map(async (member) => ({
          ...member,
          name: (await apiClient.getUser({ userId: member.id })).name,
        }))
      );
    },
  });

export const useMembers = (topicId: string) =>
  useQuery(membersQuery(topicId));

/** Under `membersQuery`'s key, so invalidating a topic's members recounts them. */
export const memberCountQuery = (topicId: string) =>
  queryOptions({
    queryKey: ["members", topicId, "count"],
    queryFn: async (): Promise<number> =>
      (await apiClient.listMembers({ topicId })).length,
  });
