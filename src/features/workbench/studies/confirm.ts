import { ApiError, type AnalysisConfirmation, type AnalysisSpec, type UnsignedClient } from "@metacensus/library-api";

export const CONFIRM_STALE_NOTICE =
  "This exploration has a newer revision, shown now. The studies were not confirmed: read them again and confirm this revision.";

export type ConfirmApi = Pick<UnsignedClient, "setAnalysisConfirmation" | "getAnalysisSpec">;

export type ConfirmOutcome =
  | { kind: "confirmed"; confirmation: AnalysisConfirmation }
  /** A newer revision was written first: nothing is confirmed, and `latest` is the reread. */
  | { kind: "stale"; latest: AnalysisSpec };

/** Confirms the spec's revision as read. A 409 `stale_revision` rereads the spec; any other failure is thrown. */
export async function confirmRevision(api: ConfirmApi, spec: AnalysisSpec): Promise<ConfirmOutcome> {
  try {
    return {
      kind: "confirmed",
      confirmation: await api.setAnalysisConfirmation({ topicId: spec.topicId, analysisSpecId: spec.id, revision: spec.revision }),
    };
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 409 && error.failure?.code === "stale_revision")) throw error;
    return { kind: "stale", latest: await api.getAnalysisSpec({ topicId: spec.topicId, analysisSpecId: spec.id }) };
  }
}
