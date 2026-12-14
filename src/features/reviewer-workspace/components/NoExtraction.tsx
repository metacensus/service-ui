import { Button, EmptyState } from "@metacensus/library-ui";
import { useRouterLink } from "@/lib/routerLink";

/** What every extraction page shows for a topic whose papers have not been extracted. */
const NoExtraction = ({ topicId }: { topicId: string }) => {
  const papers = useRouterLink()(`/topics/${topicId}/topic-papers`);
  return (
    <EmptyState
      className="mt-6"
      title="No extraction yet"
      action={
        <Button variant="secondary" href={papers.href} {...papers.linkProps}>
          Go to Papers
        </Button>
      }
    >
      Once this topic&rsquo;s papers are extracted, their data appears here for review.
    </EmptyState>
  );
};

export default NoExtraction;
