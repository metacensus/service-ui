import { useSelf } from "@/hooks/useGetUserId";
import { useProps } from "@/hooks/useProps";
import { useQueries, useQuery } from "@tanstack/react-query";
import { pendingAdmissions } from "./admissions";
import { joinMembers, memberListQuery, userQuery, usersQuery } from "./queries";

export const useUsers = () => useQuery(usersQuery());

/** A topic's members, each joined to its user. Every `GetUser` is its own
 *  query and fails alone; `isPending` and `isError` speak for the member list. */
export const useTopicMembers = (topicId: string) => {
  const list = useQuery(memberListQuery(topicId));
  const users = useQueries({
    queries: (list.data ?? []).map((member) => userQuery(member.id)),
  });
  return {
    ...list,
    members: list.data ? joinMembers(list.data, users) : undefined,
  };
};

/** Each loaded user's name by id, each its own `GetUser`. */
export const useUserNames = (userIds: readonly string[]): Record<string, string> =>
  useQueries({
    queries: [...new Set(userIds)].map(userQuery),
    combine: (users) =>
      Object.fromEntries(users.flatMap((user) => (user.data ? [[user.data.id, user.data.name]] : []))),
  });

/** Where the caller stands with a topic: a member, asking to join, or neither. */
export type Standing = "member" | "asking" | "outside";

/**
 * A topic's pending admissions, and the caller's standing and own pending
 * admission. Both wait on the topic's props and members, and the caller.
 */
export const useAdmissions = (topicId: string) => {
  const props = useProps(topicId);
  const members = useQuery(memberListQuery(topicId));
  const self = useSelf().data?.id;
  const pending = props.data && members.data && pendingAdmissions(props.data, members.data);
  const mine = self ? pending?.find((admission) => admission.target.userId === self) : undefined;
  const standing: Standing | undefined =
    !self || !pending
      ? undefined
      : members.data?.some((member) => member.id === self)
        ? "member"
        : mine
          ? "asking"
          : "outside";
  return {
    pending,
    isPending: props.isPending || members.isPending,
    isError: props.isError || members.isError,
    refetch: () => void Promise.all([props.refetch(), members.refetch()]),
    self,
    standing,
  };
};
