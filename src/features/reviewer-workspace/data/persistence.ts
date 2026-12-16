import { get as getIndexedDbValue, set as setIndexedDbValue } from "@/lib/indexdb";
import type {
  NewReviewComment,
  ReviewComment,
  ReviewerPersistenceAdapter,
  StoredComments,
} from "../types";

const STORAGE_VERSION = 1;
const STORAGE_PREFIX = "metacensus:reviewer-workspace:v1";

const memoryState = new Map<string, StoredComments>();

function emptyState(): StoredComments {
  return { version: STORAGE_VERSION, comments: [] };
}

function cloneState(state: StoredComments): StoredComments {
  return JSON.parse(JSON.stringify(state)) as StoredComments;
}

function parseState(raw: unknown): StoredComments {
  if (!raw) return emptyState();
  try {
    const parsed = (typeof raw === "string" ? JSON.parse(raw) : raw) as StoredComments;
    if (parsed.version !== STORAGE_VERSION || !Array.isArray(parsed.comments)) {
      return emptyState();
    }
    return { version: STORAGE_VERSION, comments: parsed.comments };
  } catch {
    return emptyState();
  }
}

function storageKey(topicId: string, runId: string): string {
  return `${STORAGE_PREFIX}:${topicId}:${runId}`;
}

function nextId(state: StoredComments): number {
  return Math.max(0, ...state.comments.map((comment) => comment.id)) + 1;
}

/** A run's review comments, kept in this browser: IndexedDB, or memory where it fails. */
export function createLocalReviewerPersistence(
  topicId: string,
  runId: string
): ReviewerPersistenceAdapter {
  const key = storageKey(topicId, runId);
  let useMemoryFallback = false;

  const readMemoryState = (): StoredComments => {
    return cloneState(memoryState.get(key) ?? emptyState());
  };

  const readState = async (): Promise<StoredComments> => {
    if (useMemoryFallback) return readMemoryState();

    try {
      return parseState(await getIndexedDbValue<unknown>(key));
    } catch {
      useMemoryFallback = true;
      return readMemoryState();
    }
  };

  const writeState = async (state: StoredComments): Promise<void> => {
    const nextState = cloneState(state);

    if (useMemoryFallback) {
      memoryState.set(key, nextState);
      return;
    }

    try {
      await setIndexedDbValue(key, nextState);
    } catch {
      useMemoryFallback = true;
      memoryState.set(key, nextState);
    }
  };

  return {
    async getStorageMode() {
      await readState();
      return useMemoryFallback ? "memory" : "persistent";
    },

    async listComments(requestedRunId) {
      return (await readState()).comments.filter(
        (comment) => comment.run_id === requestedRunId
      );
    },

    async addComment(comment: NewReviewComment) {
      const state = await readState();
      const stored: ReviewComment = {
        ...comment,
        id: nextId(state),
        created_at: new Date().toISOString(),
      };
      state.comments = [...state.comments, stored];
      await writeState(state);
      return stored;
    },
  };
}
