import type { ReactNode } from "react";
import { ApiError } from "@metacensus/library-api";
import { Button, EmptyState } from "@metacensus/library-ui";
import { PushRecentlyViewedTopic } from "@/app/(authenticated)/topics/[topicId]/PushRecentlyViewedTopic";
import TopicFlowNav from "@/components/partials/topics/TopicFlowNav";
import { useTopic } from "@/hooks/useTopics";
import { useRouterLink } from "@/lib/routerLink";
import TopicHeader from "./TopicHeader";

/** Wraps a topic's pages with its header and step bar; a topic that does not exist gets a message in their place. */
const TopicLayout = ({ topicId, children }: { topicId: string; children: ReactNode }) => {
  const { data, error } = useTopic(topicId);
  const link = useRouterLink();

  if (error instanceof ApiError && error.status === 404) {
    const topics = link("/topics");
    return (
      <EmptyState
        title="Topic not found"
        action={
          <Button variant="primary" href={topics.href} {...topics.linkProps}>
            Back to Topics
          </Button>
        }
      >
        This topic doesn&apos;t exist, or was removed.
      </EmptyState>
    );
  }

  return (
    <>
      <TopicHeader topicId={topicId} />
      <TopicFlowNav topicId={topicId} />
      {data && <PushRecentlyViewedTopic topicId={topicId} />}
      {children}
    </>
  );
};

export default TopicLayout;
