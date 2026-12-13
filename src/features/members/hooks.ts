import { useQueries, useQuery } from "@tanstack/react-query";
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
