"use client";

import type { TopicRecord } from "@metacensus/library-api";
import { PageHeader } from "@metacensus/library-ui";
import { useTopics } from "@/hooks/useTopics";
import { useRouterLink } from "@/lib/routerLink";

const TopicHeader = ({ topicId }: { topicId: string }) => {
  const { data: topics } = useTopics();
  const link = useRouterLink();
  const topic: TopicRecord | undefined = topics?.find((item) => item.id === topicId);

  return (
    <PageHeader
      level={2}
      title={topic?.name ?? ""}
      breadcrumb={[{ label: "Topics", ...link("/topics") }]}
      description={topic?.description}
    />
  );
};

export default TopicHeader;
