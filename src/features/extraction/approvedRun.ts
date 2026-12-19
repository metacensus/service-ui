import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { ApiError, Provenance_Act, type ApprovedRun, type ApprovedRun_Removal, type Provenance, type UnsignedClient } from "@metacensus/library-api";
import { apiClient, isUnserved } from "@/lib/apiClient";
import { retryUnlessRefused } from "./runQueries";

/** The run's latest approved version; revision 0 where no member has saved one. */
export const approvedRunQuery = (topicId: string, runId: string) =>
  queryOptions({
    queryKey: ["approved-run", topicId, runId],
    queryFn: () => apiClient.unsigned.getApprovedRun({ topicId, runId }),
    retry: (count, error) => !isUnserved(error) && retryUnlessRefused(count, error),
  });

/** A paper taken out of the run's approved version, as the API holds it. */
export type Removal = ApprovedRun_Removal;

/** Revision 0 is no approved version yet: every paper is in. */
export const hasApprovedVersion = (run: Pick<ApprovedRun, "revision">): boolean => run.revision >= 1;

export const removalsOf = (run: Pick<ApprovedRun, "removed">): ReadonlyMap<string, Removal> =>
  new Map(run.removed.map((removal) => [removal.paperId, removal]));

/** How many of `paperIds` the approved version holds. */
export const approvedCount = (removed: ReadonlyMap<string, Removal>, paperIds: readonly string[]): number =>
  paperIds.filter((id) => !removed.has(id)).length;

/** The member's own act, as a judgment records one. */
export const confirmedAct = (userId: string, now: Date): Provenance => ({
  producer: { userId, runId: "", role: "", tool: "" },
  act: Provenance_Act.Confirmed,
  method: "read",
  note: "",
  time: now.toISOString(),
});

/** The typed reason as saved: each run of control characters becomes one space, then trimmed. */
export const cleanReason = (typed: string): string => typed.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();

/**
 * The whole list after `paperIds` leave the approved version for one reason:
 * every removal already held comes first, byte for byte, with its acts, then
 * each newly removed paper with the member's one `Confirmed` act.
 */
export function withRemovals(
  held: readonly Removal[],
  paperIds: readonly string[],
  why: string,
  userId: string,
  now: Date
): Removal[] {
  const heldIds = new Set(held.map((removal) => removal.paperId));
  const added = [...new Set(paperIds)]
    .filter((id) => !heldIds.has(id))
    .map((paperId): Removal => ({ paperId, why, acts: [confirmedAct(userId, now)] }));
  return [...held, ...added];
}

/** The whole list without `paperIds`; every other removal stays as read. */
export function withoutRemovals(held: readonly Removal[], paperIds: readonly string[]): Removal[] {
  const putBack = new Set(paperIds);
  return held.filter((removal) => !putBack.has(removal.paperId));
}

export type RemovalDetail = {
  why: string;
  /** The member who confirmed it; none when no `Confirmed` act is recorded. */
  by?: string;
  at?: string;
  /** An agent suggested it before the member confirmed it. */
  suggested: boolean;
};

/** Who removed a paper, when and why, from its acts: the member's last `Confirmed`, an earlier `Produced` the agent's. */
export function removalDetail(removal: Removal): RemovalDetail {
  const at = removal.acts.map((act) => act.act).lastIndexOf(Provenance_Act.Confirmed);
  const act = removal.acts[at];
  return {
    why: removal.why,
    by: act?.producer?.userId,
    at: act?.time,
    suggested: removal.acts.slice(0, Math.max(at, 0)).some((earlier) => earlier.act === Provenance_Act.Produced),
  };
}

/** A save the API refused because the version moved: 409 `stale_revision`. */
export const isStale = (error: unknown): boolean =>
  error instanceof ApiError && error.status === 409 && error.failure?.code === "stale_revision";

/** What a save came to. A stale one carries the latest version, read again. */
export type SaveOutcome =
  | { ok: true; run: ApprovedRun }
  | { ok: false; kind: "stale"; latest: ApprovedRun | null }
  | { ok: false; kind: "failed"; error: unknown };

/** Who changed the version a save found moved, and to which revision. */
export function staleMessage(latest: ApprovedRun | null, nameOf: (userId: string) => string): string {
  const who = latest?.userId ? nameOf(latest.userId) : "Another member";
  return `${who} saved a newer approved version${latest ? ` (revision ${latest.revision})` : ""}. The list now shows it. Your reason and selection are kept: save again to apply them to it.`;
}

export const FAILED_SAVE_MESSAGE = "That save didn’t go through — nothing changed.";

export const saveFailedMessage = (outcome: Extract<SaveOutcome, { ok: false }>, nameOf: (userId: string) => string): string =>
  outcome.kind === "stale" ? staleMessage(outcome.latest, nameOf) : FAILED_SAVE_MESSAGE;

/**
 * Saves `removed`, the whole list, as the revision after `expectedRevision`. A
 * save the API finds stale reads the latest version again, which the query
 * then holds.
 */
export async function saveApprovedRun(
  queryClient: QueryClient,
  topicId: string,
  runId: string,
  expectedRevision: number,
  removed: Removal[],
  api: Pick<UnsignedClient, "updateApprovedRun"> = apiClient.unsigned
): Promise<SaveOutcome> {
  const { queryKey } = approvedRunQuery(topicId, runId);
  try {
    const run = await api.updateApprovedRun({ topicId, runId, expectedRevision, removed });
    queryClient.setQueryData(queryKey, run);
    return { ok: true, run };
  } catch (error) {
    const latest = await queryClient.fetchQuery({ ...approvedRunQuery(topicId, runId), staleTime: 0, retry: false }).catch(() => null);
    return isStale(error) ? { ok: false, kind: "stale", latest } : { ok: false, kind: "failed", error };
  }
}

export const BLANK_REASON_MESSAGE = "Give a reason before saving — nothing changed.";
