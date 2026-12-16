import { useRouterLink } from "@/lib/routerLink";
import { Button, Card, EmptyState, Notice } from "@metacensus/library-ui";

type AnalysisReadinessProps = {
  topicId: string;
  /** Whether the topic has an extraction run. */
  hasRun: boolean;
  /** Mandatory review items no member has judged; null while unknown. */
  unjudgedMandatory: number | null;
};

/** Shows no analysis: it sends the user to adjudicate the data first. */
const AnalysisReadiness = ({ topicId, hasRun, unjudgedMandatory }: AnalysisReadinessProps) => {
  const adjudicate = useRouterLink()(`/topics/${topicId}/topic-review`);
  if (!hasRun) {
    return (
      <Card title="Analysis and results" level={2}>
        <EmptyState>Analysis opens once the papers are extracted and reviewed.</EmptyState>
      </Card>
    );
  }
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
      {unjudgedMandatory === 0 ? (
        <Notice tone="success" title="Every mandatory item is judged">
          No mandatory extraction item is left without a judgment.
        </Notice>
      ) : (
        <Notice tone="info" title="Further adjudication needed before analysis">
          {unjudgedMandatory === null
            ? "Not enough of the extracted data has been adjudicated yet. Adjudicate more of it, then return here to run analyses."
            : `${unjudgedMandatory.toLocaleString("en-US")} mandatory ${
                unjudgedMandatory === 1 ? "item is" : "items are"
              } still unjudged. Adjudicate more of the data, then return here to run analyses.`}
        </Notice>
      )}
    </Card>
  );
};

export default AnalysisReadiness;
