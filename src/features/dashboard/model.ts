export type TopicRef = { id: string; name: string };

export type TopicRow = TopicRef & {
  props: number | undefined;
};

/** The stored ids are oldest first. */
export const recentTopics = (ids: string[] | undefined, topics: TopicRef[]): TopicRef[] =>
  [...(ids ?? [])]
    .reverse()
    .map((id) => topics.find((topic) => topic.id === id))
    .filter((topic): topic is TopicRef => topic !== undefined);
