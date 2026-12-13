export type TopicRef = { id: string; name: string };

export type TopicRow = TopicRef & {
  /** Undefined until the read has returned. */
  props: number | undefined;
};

/** Recently viewed ids, newest first, kept where the topic list still holds them. */
export const recentTopics = (ids: string[] | undefined, topics: TopicRef[]): TopicRef[] =>
  [...(ids ?? [])]
    .reverse()
    .map((id) => topics.find((topic) => topic.id === id))
    .filter((topic): topic is TopicRef => topic !== undefined);
