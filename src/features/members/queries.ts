import { apiClient } from "@/lib/apiClient";
import type { Member, UserRecord } from "@metacensus/library-api";
import { queryOptions } from "@tanstack/react-query";

export const usersQuery = () =>
  queryOptions({
    queryKey: ["users"],
    queryFn: () => apiClient.listUsers({}),
  });

/** One user, cached under its own key so every page shares it. */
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

/** A member's id is its user's id. */
export const memberQuery = (topicId: string, userId: string) =>
  queryOptions({
    queryKey: ["member", topicId, userId],
    queryFn: () => apiClient.getMember({ topicId, userId }),
  });

/** A topic's member and, once it has loaded, the user it names. */
export type TopicMember = Member & { user?: UserRecord };

/** Each member beside its user's query result: a member whose user is still
 *  loading or failed stays in the list, without a user. */
export const joinMembers = (
  members: readonly Member[],
  users: readonly { data?: UserRecord }[]
): TopicMember[] =>
  members.map((member, i) => ({ ...member, user: users[i]?.data }));

/** What a member is called: its user's name, else its id. */
export const memberName = (member: TopicMember): string =>
  member.user?.name ?? member.id;
