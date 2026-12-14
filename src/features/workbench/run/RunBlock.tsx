import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Analysis_Status, type Analysis } from "@metacensus/library-api";
import { Button } from "@metacensus/library-ui";
import { ChatBlock } from "../shell/ChatPane";
import { sandboxLabel } from "../entry/model";
import { analysisQuery, isRunning } from "./query";

/** The run's one line: what ran, and how it ended. */
export const runLine = (analysis: Analysis): string => {
  const what = `rev ${analysis.specRevision} · ${sandboxLabel(analysis.sandbox) ?? "sandbox"}`;
  switch (analysis.status) {
    case Analysis_Status.Complete:
      return `Run complete · ${what}`;
    case Analysis_Status.Failed:
      return `Run failed · ${what}: ${analysis.error}`;
    default:
      return `Running · ${what}`;
  }
};

export type RunBlockViewProps = {
  analysis: Analysis;
  /** Folded to its one line; a running block is never folded. */
  folded: boolean;
  onFoldedChange: (folded: boolean) => void;
};

/** A run in the chat: open with its progress while it runs, folded to one line once it ends, and reopened from that line. */
export function RunBlockView({ analysis, folded, onFoldedChange }: RunBlockViewProps) {
  const running = isRunning(analysis);
  if (folded && !running)
    return (
      <ChatBlock edge="agent" label="Run">
        <p className="flex flex-wrap items-center gap-2">
          <span>{runLine(analysis)}</span>
          <Button variant="text" size="compact" onClick={() => onFoldedChange(false)}>
            Show run
          </Button>
        </p>
      </ChatBlock>
    );
  return (
    <ChatBlock edge="agent" label="Run">
      <p className="font-semibold">{runLine(analysis)}</p>
      {running ? (
        <div role="progressbar" aria-label="Run progress" className="mt-2 h-1 overflow-hidden rounded bg-(--mc-hairline)">
          <div className="h-full w-1/3 animate-pulse rounded" style={{ background: "var(--wb-agent)" }} />
        </div>
      ) : (
        <>
          <ul className="mt-1 flex flex-col gap-0.5">
            {analysis.receipt?.fits.map((fit, i) => (
              <li key={i}>
                Fitted revision {fit.specRevision}
                {fit.afterResultSeen && ", after a result was seen"}
              </li>
            ))}
            {analysis.receipt?.library && <li>Library {analysis.receipt.library}</li>}
          </ul>
          <Button variant="text" size="compact" onClick={() => onFoldedChange(true)}>
            Fold run
          </Button>
        </>
      )}
    </ChatBlock>
  );
}

/** The chat's block for a run the member started, polled until it ends. */
export function RunBlock({ analysis: started }: { analysis: Analysis }) {
  const { data } = useQuery({ ...analysisQuery(started.topicId, started.id), initialData: started });
  const [folded, setFolded] = useState(true);
  return <RunBlockView analysis={data} folded={folded} onFoldedChange={setFolded} />;
}
