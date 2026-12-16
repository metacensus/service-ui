// Concern flags on a standardized mapping: a note a person keeps about how a
// printed form was mapped to a vocabulary entry. They live in this browser's
// storage and are never sent anywhere or read by any review.

type Store = Pick<Storage, "getItem" | "setItem">;

const browserStore = (): Store | null => {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
};

/** The storage key of a run's concerns. */
export const concernStorageKey = (topicId: string, runId: string) =>
  `metacensus-schema-concerns:${JSON.stringify([topicId, runId])}`;

/** A concern's key within its run: the entry the printed form was mapped to, and the form. */
export const concernKey = (vocabulary: string, id: string, printed: string) =>
  JSON.stringify([vocabulary, id, printed]);

/** The run's concerns by `concernKey`; none where storage is unavailable or holds something else. */
export function readConcerns(
  topicId: string,
  runId: string,
  store: Store | null = browserStore()
): Record<string, string> {
  try {
    const stored: unknown = JSON.parse(store?.getItem(concernStorageKey(topicId, runId)) ?? "null");
    if (typeof stored !== "object" || stored === null || Array.isArray(stored)) return {};
    return Object.fromEntries(Object.entries(stored).filter(([, note]) => typeof note === "string"));
  } catch {
    return {};
  }
}

/** Stores the run's concerns; where storage refuses, they last until the page is left. */
export function writeConcerns(
  topicId: string,
  runId: string,
  concerns: Record<string, string>,
  store: Store | null = browserStore()
): void {
  try {
    store?.setItem(concernStorageKey(topicId, runId), JSON.stringify(concerns));
  } catch {
    // Storage is full or refused: the caller's copy still holds the concerns.
  }
}
