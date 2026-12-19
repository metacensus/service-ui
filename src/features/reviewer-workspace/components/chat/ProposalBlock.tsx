"use client";

// An agent's proposal against the approved version now held, with the one click that saves it.

import { useRef, useState } from "react";
import { Button, ChatBlock, Notice } from "@metacensus/library-ui";
import type { RunChatMessage_Proposal } from "@metacensus/library-api";
import type { ApprovedRunControls } from "../../hooks/useApprovedRun";
import { proposalChanges, proposalState } from "../../model/runChat";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function ProposalBlock({
  proposal,
  approved,
  titleFor,
  onApply,
}: {
  proposal: RunChatMessage_Proposal;
  approved: ApprovedRunControls;
  titleFor: (paperId: string) => string;
  /** Saves it; resolves to the message when the save did not go through. */
  onApply: () => Promise<string | null>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pressed = useRef(false);
  const run = approved.version;
  if (!run) return null;
  const state = proposalState(proposal, run);
  const changes = proposalChanges(proposal, run.removed);

  async function apply() {
    if (pressed.current) return;
    pressed.current = true;
    setPending(true);
    setError(null);
    setError(await onApply());
    pressed.current = false;
    setPending(false);
  }

  return (
    <ChatBlock edge="agent" title="Proposed change to the approved version">
      {changes.removed.length > 0 && (
        <section aria-label="Papers to remove">
          <h4 className="font-semibold">Remove {plural(changes.removed.length, "paper")}</h4>
          <ul className="mt-1 list-disc pl-5">
            {changes.removed.map((removal) => (
              <li key={removal.paperId}>
                <span className="font-medium">{titleFor(removal.paperId)}</span>: {removal.why}
              </li>
            ))}
          </ul>
        </section>
      )}
      {changes.putBack.length > 0 && (
        <section aria-label="Papers to put back" className="mt-2">
          <h4 className="font-semibold">Put back {plural(changes.putBack.length, "paper")}</h4>
          <ul className="mt-1 list-disc pl-5">
            {changes.putBack.map((removal) => (
              <li key={removal.paperId}>
                <span className="font-medium">{titleFor(removal.paperId)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {state === "open" && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button type="button" size="compact" aria-busy={pending} aria-disabled={pending} onClick={() => void apply()}>
            Apply
          </Button>
          <span className="text-xs text-muted-foreground">Nothing changes until you apply it.</span>
        </div>
      )}
      {state === "stale" && (
        <p className="mt-3 text-xs text-muted-foreground" data-testid="proposal-stale">
          The approved version has changed since the agent suggested this, so it cannot be applied. Ask the agent again.
        </p>
      )}
      {state === "applied" && <p className="mt-3 text-xs text-muted-foreground">Applied.</p>}
      {state === "unchanged" && <p className="mt-3 text-xs text-muted-foreground">The approved version already holds this.</p>}
      <div role="alert" className="mt-2">
        {error && <Notice tone="alert">{error}</Notice>}
      </div>
    </ChatBlock>
  );
}
