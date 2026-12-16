import type { ReactNode } from "react";
import { ApiError } from "@metacensus/library-api";
import { Button, EmptyState } from "@metacensus/library-ui";
import { PushRecentlyViewedTopic } from "@/app/(authenticated)/topics/[topicId]/PushRecentlyViewedTopic";
import TopicFlowNav from "@/components/partials/topics/TopicFlowNav";
import { useTopic } from "@/hooks/useTopics";
import { useRouterLink } from "@/lib/routerLink";
import TopicHeader from "./TopicHeader";

const TopicLayout = ({ topicId, children }: { topicId: string; children: ReactNode }) => {
  const { data, error } = useTopic(topicId);
  const link = useRouterLink();

  if (error instanceof ApiError && error.status === 404) {
    const topics = link("/topics");
    return (
      // The page's h1 takes the empty state's title, so the page names itself.
      <EmptyState
        action={
          <Button variant="primary" href={topics.href} {...topics.linkProps}>
            Back to Topics
          </Button>
        }
      >
        <h1 className="mc-empty-title">Topic not found</h1>
        <p>This topic doesn&apos;t exist, or was removed.</p>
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
