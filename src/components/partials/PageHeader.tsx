"use client";

import { PageHeader } from "@metacensus/library-ui";
import { useTopics } from "@/hooks/useTopics";
import { useRouterLink } from "@/lib/routerLink";

/** The topic layout's header: the topic's name over a breadcrumb to Topics, and its description. */
const TopicHeader = ({ topicId }: { topicId: string }) => {
  const { data: topics } = useTopics();
  const link = useRouterLink();
  const topic = topics?.find((item) => item.id === topicId);

  return (
    <PageHeader
      title={topic?.name ?? ""}
      breadcrumb={[{ label: "Topics", ...link("/topics") }]}
      description={topic?.description}
    />
  );
};

export default TopicHeader;
