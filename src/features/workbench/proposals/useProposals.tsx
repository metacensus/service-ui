import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, type AnalysisSpec } from "@metacensus/library-api";
import { apiClient } from "@/lib/apiClient";
import type { AgentReply } from "../chat/seam";
import type { ChatThread } from "../chat/thread";
import { SANDBOXES } from "../entry/model";
import { analysesQuery } from "../entry/useExplorations";
import { runFailure } from "../run/RunButton";
import { useSandbox } from "../run/useSandbox";
import type { Proposed } from "../shell/section";
import { changesOf } from "../spec/changes";
import { contentOf, type SpecContent, type SpecPatch } from "../spec/model";
import type { SpecHandle } from "../spec/useSpec";
import { linesOf, picked, statusOf, whole, type Marks } from "./model";
import { ProposalBlock } from "./ProposalBlock";

/** How long the controls an Apply wrote flash in the member's colour, in ms. */
export const FLASH_MS = 1000;

type Proposal = Extract<AgentReply, { kind: "proposal" }>;

type Acted = { status: "applied"; count: number; previous: SpecContent } | { status: "dismissed" };

export const NOT_CONFIRMED = "Applied. Confirm the studies on this revision, then run it.";
export const NO_SANDBOX = "Applied. Choose a sandbox in the chat's header to run it.";

const writeFailure = (error: unknown) =>
  `The proposal was not applied: ${error instanceof ApiError ? (error.failure?.error ?? error.message) : "the write failed"}.`;

/** The chat's proposals: which one is live, what each became, and what the
 *  canvas marks for them. Each previews, applies and undoes through the spec hook. */
export function useProposals(topicId: string, chat: ChatThread, spec: SpecHandle): {
  /** Draws the proposal at `index` of the thread. */
  block: (reply: Proposal, index: number) => ReactNode;
  marks: Marks;
} {
  const queryClient = useQueryClient();
  const { thread } = useSyncExternalStore(chat.subscribe, chat.getState);
  const newest = thread.reduce((last, entry, i) => (entry.from === "agent" && entry.reply.kind === "proposal" ? i : last), -1);
  const [acted, setActed] = useState<ReadonlyMap<number, Acted>>(new Map());
  const [busy, setBusy] = useState<number>();
  const [failure, setFailure] = useState<{ index: number; text: string }>();
  const [applied, setApplied] = useState<Proposed>();
  const sandbox = useSandbox(topicId, spec.latest?.id ?? "");

  // The spec without a preview, which each proposal is read against.
  const rest = useRef<SpecContent>(undefined);
  if (!spec.view?.proposed) rest.current = spec.view?.content;
  const base = rest.current;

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

  const run = async (saved: AnalysisSpec): Promise<string | undefined> => {
    const kind = SANDBOXES.find((s) => s.value === sandbox)?.kind;
    if (saved.confirmation?.revision !== saved.revision) return NOT_CONFIRMED;
    if (kind === undefined) return NO_SANDBOX;
    try {
      const analysis = await apiClient.unsigned.createAnalysis({ topicId, analysisSpecId: saved.id, specRevision: saved.revision, sandbox: kind });
      queryClient.setQueryData(analysesQuery(topicId).queryKey, (old) => [...(old ?? []), analysis]);
    } catch (error) {
      return runFailure(error);
    }
  };

  /** Writes a patch over the spec and marks the block `next`, unless a newer
   *  revision was met first, which the spec hook says. */
  const write = async (index: number, patch: SpecPatch, next: (previous: SpecContent) => Acted | undefined, andRun = false) => {
    const previous = base;
    if (!previous) return;
    setBusy(index);
    setFailure(undefined);
    spec.preview(undefined);
    try {
      const outcome = await spec.write(patch);
      if (outcome.kind === "stale") return;
      const written = outcome.kind === "held" ? outcome.draft : contentOf(outcome.spec);
      setApplied(changesOf(previous, written));
      act(index, next(previous));
      const ran = andRun && outcome.kind !== "held" ? await run(outcome.spec) : undefined;
      if (ran) setFailure({ index, text: ran });
    } catch (error) {
      setFailure({ index, text: writeFailure(error) });
    } finally {
      setBusy(undefined);
    }
  };

  const block = (reply: Proposal, index: number) => {
    const done = acted.get(index);
    return (
      <ProposalBlock
        effect={reply.effect}
        lines={base ? linesOf(base, reply.patch) : []}
        status={statusOf(index, newest, done?.status)}
        applied={done?.status === "applied" ? done.count : undefined}
        busy={busy === index}
        failure={failure?.index === index ? failure.text : undefined}
        onPreview={(ticked) => spec.preview(ticked && base ? picked(base, reply.patch, ticked) : undefined)}
        onApply={(ticked, andRun) =>
          base && void write(index, picked(base, reply.patch, ticked), (previous) => ({ status: "applied", count: ticked.length, previous }), andRun)
        }
        onUndo={() => done?.status === "applied" && void write(index, whole(done.previous), () => undefined)}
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
