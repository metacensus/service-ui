import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { ApiError } from "@metacensus/library-api";
import type { AgentReply } from "../chat/seam";
import type { ChatThread } from "../chat/thread";
import type { Proposed } from "../shell/section";
import { changesOf } from "../spec/changes";
import { contentOf, type SpecContent, type SpecPatch } from "../spec/model";
import type { SpecHandle } from "../spec/useSpec";
import { changesModel, linesOf, picked, statusOf, undoable, whole, type Marks } from "./model";
import { ProposalBlock } from "./ProposalBlock";

/** How long the controls an Apply wrote flash in the member's colour, in ms. */
export const FLASH_MS = 1000;

/** What an applied change to the model leaves the member to do. */
export const CONFIRM_THEN_RUN = "The model changed, so this revision is not confirmed yet. Confirm the studies below, then run it.";

type Proposal = Extract<AgentReply, { kind: "proposal" }>;

type Acted =
  /** `revision` is the one the Apply wrote; its Undo stands only while that revision is the latest. */
  | { status: "applied"; count: number; previous: SpecContent; revision: number | undefined; note?: string }
  | { status: "dismissed" };

const writeFailure = (error: unknown) =>
  `The change was not saved: ${error instanceof ApiError ? (error.failure?.error ?? error.message) : "the write failed"}.`;

/** The chat's proposals: which one is live, what each became, and what the
 *  canvas marks for them. Each previews, applies and undoes through the spec hook. */
export function useProposals(chat: ChatThread, spec: SpecHandle): {
  /** Draws the proposal at `index` of the thread. */
  block: (reply: Proposal, index: number) => ReactNode;
  marks: Marks;
} {
  const { thread } = useSyncExternalStore(chat.subscribe, chat.getState);
  const newest = thread.reduce((last, entry, i) => (entry.from === "agent" && entry.reply.kind === "proposal" ? i : last), -1);
  const [acted, setActed] = useState<ReadonlyMap<number, Acted>>(new Map());
  const [busy, setBusy] = useState<number>();
  const [failure, setFailure] = useState<{ index: number; text: string }>();
  const [applied, setApplied] = useState<Proposed>();
  const base = spec.content;

  useEffect(() => {
    if (!applied) return;
    const timer = setTimeout(() => setApplied(undefined), FLASH_MS);
    return () => clearTimeout(timer);
  }, [applied]);

  const act = (index: number, next: Acted | undefined) =>
    setActed((was) => {
      const map = new Map(was);
      if (next) map.set(index, next);
      else map.delete(index);
      return map;
    });

  /** Writes a patch over the spec and marks the block with what `next` makes
   *  of the revision written, unless a newer revision was met first, which the
   *  spec hook says. */
  const write = async (index: number, patch: SpecPatch, next: (previous: SpecContent, revision: number | undefined) => Acted | undefined) => {
    if (!base) return;
    setBusy(index);
    setFailure(undefined);
    spec.preview(undefined);
    try {
      const outcome = await spec.write(patch);
      if (outcome.kind === "stale") return;
      const written = outcome.kind === "held" ? outcome.draft : contentOf(outcome.spec);
      setApplied(changesOf(base, written));
      act(index, next(base, outcome.kind === "held" ? undefined : outcome.spec.revision));
    } catch (error) {
      setFailure({ index, text: writeFailure(error) });
    } finally {
      setBusy(undefined);
    }
  };

  const block = (reply: Proposal, index: number) => {
    const done = acted.get(index);
    const canUndo = done?.status === "applied" && undoable(done.revision, spec.latest?.revision);
    return (
      <ProposalBlock
        effect={reply.effect}
        lines={base ? linesOf(base, reply.patch) : []}
        status={statusOf(index, newest, done?.status)}
        applied={done?.status === "applied" ? done.count : undefined}
        note={done?.status === "applied" ? done.note : undefined}
        busy={busy === index}
        saving={spec.saving}
        failure={failure?.index === index ? failure.text : undefined}
        onPreview={(ticked) => spec.preview(ticked && base ? picked(base, reply.patch, ticked) : undefined)}
        onApply={(ticked) =>
          base &&
          void write(index, picked(base, reply.patch, ticked), (previous, revision) => ({
            status: "applied",
            count: ticked.length,
            previous,
            revision,
            note: changesModel(ticked) ? CONFIRM_THEN_RUN : undefined,
          }))
        }
        onUndo={canUndo ?() => void write(index, whole(done.previous), () => undefined) : undefined}
        onDismiss={() => act(index, { status: "dismissed" })}
        onRestore={() => act(index, undefined)}
      />
    );
  };

  const live = newest >= 0 && !acted.has(newest) ? thread[newest] : undefined;
  const patch = live?.from === "agent" && live.reply.kind === "proposal" ? live.reply.patch : undefined;
  return {
    block,
    marks: {
      pending: patch && base && !spec.view?.proposed ? linesOf(base, patch) : undefined,
      applied,
    },
  };
}
