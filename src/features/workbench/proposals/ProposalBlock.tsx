import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from "react";
import type { AnalysisSpec_Change } from "@metacensus/library-api";
import { Button, Checkbox, Notice } from "@metacensus/library-ui";
import { ChatBlock } from "../shell/ChatPane";
import { plural } from "../your-data/model";
import { changesModel, idOf, lineText, type Status } from "./model";

export type ProposalBlockProps = {
  /** The proposal's effect on the studies that can be pooled and left out, as the agent states it. */
  effect: string;
  /** Its changes from the spec, one line each. */
  lines: readonly AnalysisSpec_Change[];
  status: Status;
  /** How many changes its Apply wrote. */
  applied?: number;
  /** A write of this proposal is in flight. */
  busy: boolean;
  failure?: string;
  /** Puts the ticked changes in view on the canvas, or, with undefined, the spec alone. */
  onPreview: (ticked: readonly AnalysisSpec_Change[] | undefined) => void;
  onApply: (ticked: readonly AnalysisSpec_Change[], run: boolean) => void;
  onUndo: () => void;
  onDismiss: () => void;
  onRestore: () => void;
};

export const titleOf = (lines: readonly unknown[]) => `Proposal · ${plural(lines.length, "change", "changes")}`;

/** A folded block: what became of the proposal, and the one way back. */
const Folded = ({ text, action, onAction, busy, failure }: { text: string; action: string; onAction: () => void; busy: boolean; failure?: string }) => (
  <ChatBlock edge="agent" label="Proposal">
    <p className="flex items-center gap-1">
      {text} ·
      <Button variant="text" size="compact" disabled={busy} onClick={onAction}>
        {action}
      </Button>
    </p>
    {failure && <Notice tone="alert">{failure}</Notice>}
  </ChatBlock>
);

/** One proposal in the chat: live, it offers its changes; otherwise it says
 *  what became of it. */
export function ProposalBlock(props: ProposalBlockProps) {
  const { effect, lines, status, applied = 0, busy, failure, onUndo, onRestore } = props;
  if (status === "applied")
    return <Folded text={`Applied ${plural(applied, "change", "changes")}`} action="Undo" onAction={onUndo} busy={busy} failure={failure} />;
  if (status === "dismissed") return <Folded text="Proposal dismissed" action="Restore" onAction={onRestore} busy={busy} />;
  if (status === "superseded")
    return (
      <ChatBlock edge="agent" label="Proposal">
        <p className="font-semibold">{titleOf(lines)}</p>
        <p>{effect}</p>
        <p className="text-(--mc-ink-secondary)">Superseded by a newer proposal.</p>
      </ChatBlock>
    );
  return <Live {...props} />;
}

/** The live proposal: its changes, each ticked to apply, and its effect.
 *  Hovering it, focusing it or pressing Preview puts it in view on the
 *  canvas; Enter on the block applies it and Escape unpins it. */
function Live({ effect, lines, busy, failure, onPreview, onApply, onDismiss }: ProposalBlockProps) {
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const ticked = lines.filter((line) => !unticked.has(idOf(line)));
  const showing = !busy && (hovered || focused || pinned);

  const tickedKey = ticked.map(idOf).join(" ");
  const shown = useRef(false);
  useEffect(() => {
    if (!showing && !shown.current) return;
    shown.current = showing;
    onPreview(showing ? ticked : undefined);
  }, [showing, tickedKey]);
  useEffect(() => () => void (shown.current && onPreview(undefined)), []);

  const title = titleOf(lines);
  const apply = (run: boolean) => ticked.length > 0 && !busy && onApply(ticked, run);
  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      setPinned(false);
      setFocused(false);
    } else if (event.key === "Enter" && event.target === event.currentTarget) {
      event.preventDefault();
      apply(false);
    }
  };
  const blur = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
  };
  const focus = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setFocused(true);
  };

  return (
    <ChatBlock edge="agent" label="Proposal">
      <div
        role="group"
        aria-label={title}
        tabIndex={0}
        className="flex flex-col gap-2 rounded-sm outline-offset-4 focus-visible:outline-2 focus-visible:outline-(--wb-agent)"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={focus}
        onBlur={blur}
        onKeyDown={keyDown}
      >
        <p className="font-semibold">{title}</p>
        <ul aria-label="Changes" className="flex flex-col gap-1">
          {lines.map((line) => (
            <li key={idOf(line)}>
              <Checkbox
                label={lineText(line)}
                checked={!unticked.has(idOf(line))}
                onChange={() =>
                  setUnticked((was) => {
                    const next = new Set(was);
                    if (!next.delete(idOf(line))) next.add(idOf(line));
                    return next;
                  })
                }
              />
            </li>
          ))}
        </ul>
        <p>{effect}</p>
        <div className="flex flex-wrap gap-2">
          <Button size="compact" disabled={busy || ticked.length === 0} onClick={() => apply(false)}>
            Apply
          </Button>
          {changesModel(lines) && (
            <Button size="compact" variant="secondary" disabled={busy || ticked.length === 0} onClick={() => apply(true)}>
              Apply and run
            </Button>
          )}
          <Button size="compact" variant="secondary" aria-pressed={pinned} onClick={() => setPinned(!pinned)}>
            Preview
          </Button>
          <Button size="compact" variant="text" disabled={busy} onClick={onDismiss}>
            Dismiss
          </Button>
        </div>
        {failure && <Notice tone="alert">{failure}</Notice>}
      </div>
    </ChatBlock>
  );
}
