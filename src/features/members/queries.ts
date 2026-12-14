import { apiClient } from "@/lib/apiClient";
import type { Member, UserRecord } from "@metacensus/library-api";
import { queryOptions } from "@tanstack/react-query";

export const usersQuery = () =>
  queryOptions({
    queryKey: ["users"],
    queryFn: () => apiClient.listUsers({}),
  });

export const userQuery = (userId: string) =>
  queryOptions({
    queryKey: ["user", userId],
    queryFn: () => apiClient.getUser({ userId }),
  });

export const memberListQuery = (topicId: string) =>
  queryOptions({
    queryKey: ["member-list", topicId],
    queryFn: () => apiClient.listMembers({ topicId }),
  });

/** When `userId` joined the topic. */
export const memberGetQuery = (topicId: string, userId: string | undefined) =>
  queryOptions({
    queryKey: ["member-get", topicId, userId],
    queryFn: () => apiClient.getMember({ topicId, userId: userId! }),
    enabled: !!userId,
  });

export const isMember = (members: readonly Member[], userId: string): boolean =>
  members.some((member) => member.id === userId);

export type TopicMember = Member & { user?: UserRecord; userPending?: boolean };

/** A member whose user is still loading or failed stays in the list, without a user. */
export const joinMembers = (
  members: readonly Member[],
  users: readonly { data?: UserRecord; isPending?: boolean }[]
): TopicMember[] =>
  members.map((member, i) => ({
    ...member,
    user: users[i]?.data,
    userPending: users[i]?.isPending,
  }));

export const memberName = (member: TopicMember): string =>
  member.user?.name || (member.userPending ? "Loading…" : member.id);
