import type { Progress } from "@/features/reviewer-workspace/model/extractionSummary";
import { resolveRunId } from "@/features/reviewer-workspace/data/runResolver";
import { useRouterLink } from "@/lib/routerLink";
import { Button, Card, EmptyState, Notice } from "@metacensus/library-ui";

type AnalysisReadinessProps = {
  topicId: string;
  /** Ambiguous review tasks, decided of total; null while unknown. */
  ambiguous: Progress | null;
};

/** Shows no analysis: it sends the user to adjudicate the data first. */
const AnalysisReadiness = ({ topicId, ambiguous }: AnalysisReadinessProps) => {
  const adjudicate = useRouterLink()(`/topics/${topicId}/topic-review`);
  if (!resolveRunId(topicId)) {
    return (
      <Card title="Analysis and results" level={2}>
        <EmptyState>Analysis opens once the papers are extracted and reviewed.</EmptyState>
      </Card>
    );
  }
  const remaining = ambiguous ? ambiguous.total - ambiguous.made : null;

  return (
    <Card
      title="Analysis and results"
      level={2}
      actions={
        <Button variant="secondary" href={adjudicate.href} {...adjudicate.linkProps}>
          Adjudicate now
        </Button>
      }
    >
      <Notice tone="info" title="Further adjudication needed before analysis">
        {remaining !== null && remaining > 0
          ? `${remaining.toLocaleString("en-US")} low-confidence extraction ${
              remaining === 1 ? "decision is" : "decisions are"
            } still open. Adjudicate more of the data, then return here to run analyses.`
          : "Not enough of the extracted data has been adjudicated yet. Adjudicate more of it, then return here to run analyses."}
      </Notice>
    </Card>
  );
};

export default AnalysisReadiness;
