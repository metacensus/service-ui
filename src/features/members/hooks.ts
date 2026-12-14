import { useSelf } from "@/hooks/useGetUserId";
import { useProps, useTopicVotes } from "@/hooks/useProps";
import { useQueries, useQuery } from "@tanstack/react-query";
import { pendingAdmissions } from "./admissions";
import { contributors, joinMembers, memberListQuery, userQuery, usersQuery } from "./queries";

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

/** Everyone who joined, proposed or voted on a topic, each joined to its user
 *  and marked a member or not. `isPending` and `isError` speak for the three
 *  reads it is drawn from. */
export const useContributors = (topicId: string) => {
  const list = useQuery(memberListQuery(topicId));
  const props = useProps(topicId);
  const votes = useTopicVotes(topicId);
  const people = list.data && props.data && votes.data && contributors(list.data, props.data, votes.data);
  const users = useQueries({ queries: (people || []).map((person) => userQuery(person.id)) });
  const reads = [list, props, votes];
  return {
    contributors: people ? joinMembers(people, users) : undefined,
    isPending: reads.some((read) => read.isPending),
    isError: reads.some((read) => read.isError),
    refetch: () => void Promise.all(reads.map((read) => read.refetch())),
  };
};

/** Where the caller stands with a topic: a member, asking to join, or neither. */
export type Standing = "member" | "asking" | "outside";

/**
 * A topic's pending admissions and members, and where the caller stands. All
 * three wait on the topic's props and members, and the caller.
 */
export const useAdmissions = (topicId: string) => {
  const props = useProps(topicId);
  const members = useQuery(memberListQuery(topicId));
  const self = useSelf().data?.id;
  const pending = props.data && members.data && pendingAdmissions(props.data, members.data);
  const standing: Standing | undefined =
    !self || !pending
      ? undefined
      : members.data?.some((member) => member.id === self)
        ? "member"
        : pending.some((admission) => admission.target.userId === self)
          ? "asking"
          : "outside";
  return {
    pending,
    members: members.data,
    isPending: props.isPending || members.isPending,
    isError: props.isError || members.isError,
    refetch: () => void Promise.all([props.refetch(), members.refetch()]),
    self,
    standing,
  };
};
