import { beforeEach, describe, expect, it, vi } from "vitest";

const indexedDb = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
  del: vi.fn(),
}));

vi.mock("@/lib/indexdb", () => indexedDb);

import { createLocalReviewerPersistence } from "./persistence";

describe("local reviewer persistence", () => {
  beforeEach(() => {
    indexedDb.get.mockReset();
    indexedDb.set.mockReset();
    indexedDb.del.mockReset();
  });

  it("reports persistent storage when IndexedDB is available", async () => {
    indexedDb.get.mockResolvedValue(undefined);
    indexedDb.set.mockResolvedValue(undefined);
    const adapter = createLocalReviewerPersistence("topic-persistent", "run-1");

    expect(await adapter.getStorageMode()).toBe("persistent");
    await adapter.addComment({
      run_id: "run-1",
      paper_id: "paper-1",
      row_index: null,
      field: null,
      author: "Reviewer",
      text: "Note",
    });
    expect(indexedDb.set).toHaveBeenCalledOnce();
    expect(await adapter.getStorageMode()).toBe("persistent");
  });

  it("keeps state in memory and reports the fallback after a write failure", async () => {
    indexedDb.get.mockResolvedValue(undefined);
    indexedDb.set.mockRejectedValue(new Error("storage unavailable"));
    const adapter = createLocalReviewerPersistence("topic-memory", "run-1");

    await adapter.addComment({
      run_id: "run-1",
      paper_id: "paper-1",
      row_index: null,
      field: null,
      author: "Reviewer",
      text: "Session note",
    });

    expect(await adapter.getStorageMode()).toBe("memory");
    expect(await adapter.listComments("run-1")).toHaveLength(1);
  });

  it("starts empty over a stored state that is not the current shape", async () => {
    indexedDb.get.mockResolvedValue({
      version: 1,
      actions: [],
      comments: [
        { id: 1, run_id: "run-1", paper_id: "paper-1", row_index: null, field: null, author: "Reviewer", text: "Note", created_at: "2026-01-01T00:00:00Z" },
      ],
    });
    const adapter = createLocalReviewerPersistence("topic-shape", "run-1");

    expect(await adapter.listComments("run-1")).toEqual([]);
    expect(await adapter.listActionHistory("run-1")).toEqual([]);
  });

  it("reads the current stored shape", async () => {
    const comment = {
      id: 1,
      run_id: "run-1",
      paper_id: "paper-1",
      row_index: null,
      field: null,
      author: "Reviewer",
      text: "Note",
      created_at: "2026-01-01T00:00:00Z",
    };
    indexedDb.get.mockResolvedValue({ version: 1, actions: [], actionHistory: [], comments: [comment] });
    const adapter = createLocalReviewerPersistence("topic-current", "run-1");

    expect(await adapter.listComments("run-1")).toEqual([comment]);
  });
});
