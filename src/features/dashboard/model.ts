import type { Member } from "@metacensus/library-api";

export type TopicRef = { id: string; name: string };

export type TopicRow = {
  id: string;
  name: string;
  /** The member's date of joining, as the Client returns it. */
  joined: string;
  /** Every prop of the topic; undefined until the read has returned. */
  props: number | undefined;
};

/** The member's own membership of a topic, if the topic's members hold one. */
export const membershipOf = (members: Member[], selfId: string): Member | undefined =>
  members.find((member) => member.id === selfId);

/** Recently viewed ids, newest first, kept where the topic list still holds them. */
export const recentTopics = (ids: string[] | undefined, topics: TopicRef[]): TopicRef[] =>
  [...(ids ?? [])]
    .reverse()
    .map((id) => topics.find((topic) => topic.id === id))
    .filter((topic): topic is TopicRef => topic !== undefined);

const date = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

/** A joined date for display; empty where the Client sent none or one that is not a date. */
export const formatJoined = (joined: string): string => {
  const at = new Date(joined);
  return joined && !Number.isNaN(at.getTime()) ? date.format(at) : "";
};
