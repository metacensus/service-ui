import { useState } from "react";
import { ApiError, type Analysis, type AnalysisConfirmation } from "@metacensus/library-api";
import { Button, Notice } from "@metacensus/library-ui";
import { apiClient } from "@/lib/apiClient";
import { SANDBOXES, type Sandbox } from "../entry/model";
import { useSandbox } from "./useSandbox";

export type RunButtonViewProps = {
  /** The exploration's sandbox; until one is chosen there is nothing to run in. */
  sandbox: Sandbox | undefined;
  starting: boolean;
  error: string | undefined;
  onRun: () => void;
};

export type RunButtonProps = {
  topicId: string;
  confirmation: AnalysisConfirmation;
  onStarted: (analysis: Analysis) => void;
};

/** Why a run did not start, for the member. */
export const runFailure = (error: unknown) =>
  error instanceof ApiError && error.failure?.code === "unconfirmed"
    ? "This revision is no longer confirmed. Confirm the studies again to run them."
    : "The run could not start. Try again.";

/** Starts an analysis of the confirmed revision in `sandbox`. */
export const startRun = (confirmation: AnalysisConfirmation, sandbox: Sandbox): Promise<Analysis> =>
  apiClient.unsigned.createAnalysis({
    topicId: confirmation.topicId,
    analysisSpecId: confirmation.analysisSpecId,
    specRevision: confirmation.revision,
    sandbox: SANDBOXES.find((s) => s.value === sandbox)!.kind,
  });

/** The studies' foot once they are confirmed: **Run**, with why it cannot run yet or why it did not start. */
export function RunButtonView({ sandbox, starting, error, onRun }: RunButtonViewProps) {
  return (
    <div className="flex flex-col items-start gap-2 border-t border-(--mc-hairline) pt-4">
      <Button disabled={starting || sandbox === undefined} onClick={onRun}>
        Run
      </Button>
      {sandbox === undefined && <p className="text-sm">Choose a sandbox in the chat's header to run the studies.</p>}
      {error && <Notice tone="alert">{error}</Notice>}
    </div>
  );
}

/** **Run** starts an analysis of the confirmed revision in the exploration's sandbox. */
export function RunButton({ topicId, confirmation, onStarted }: RunButtonProps) {
  const sandbox = useSandbox(topicId, confirmation.analysisSpecId);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string>();

  const run = async () => {
    if (sandbox === undefined) return;
    setStarting(true);
    setError(undefined);
    try {
      onStarted(await startRun(confirmation, sandbox));
    } catch (caught) {
      setError(runFailure(caught));
    } finally {
      setStarting(false);
    }
  };

  return <RunButtonView sandbox={sandbox} starting={starting} error={error} onRun={() => void run()} />;
}
