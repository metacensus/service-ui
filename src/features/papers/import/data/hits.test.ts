import { ApiError, type Publication } from "@metacensus/library-api";
import { describe, expect, it, vi } from "vitest";
import { type HitRow, importHit } from "./hits";

const publication = (id: string): Publication => ({
  id,
  doi: "10.1000/xyz123",
  identifiers: [],
  pmid: "31452104",
  title: "Sleep",
  journal: "",
  published: "2021",
  abstract: "",
  authors: [],
});

const hit = (id: string): HitRow => ({
  publication: publication(id),
  paperId: "",
});

const writes = (paper: () => Promise<unknown> = () => Promise.resolve({})) => ({
  unsigned: { createPublication: vi.fn(() => Promise.resolve(publication("pub-new"))) },
  createPaper: vi.fn(paper),
});

describe("importHit", () => {
  it("adds a stored publication's paper without storing it again", async () => {
    const client = writes();

    expect(await importHit("t1", hit("pub-1"), client as never)).toBe("added");
    expect(client.unsigned.createPublication).not.toHaveBeenCalled();
    expect(client.createPaper).toHaveBeenCalledWith({
      topicId: "t1",
      content: { topicId: "t1", publicationId: "pub-1" },
    });
  });

  it("stores a provider's record first, then adds its paper", async () => {
    const client = writes();

    expect(await importHit("t1", hit(""), client as never)).toBe("added");
    expect(client.unsigned.createPublication).toHaveBeenCalledWith({
      doi: "10.1000/xyz123",
      pmid: "31452104",
    });
    expect(client.createPaper).toHaveBeenCalledWith({
      topicId: "t1",
      content: { topicId: "t1", publicationId: "pub-new" },
    });
  });

  it("counts a 409 on the paper as already in the topic", async () => {
    const client = writes(() =>
      Promise.reject(new ApiError("POST", "/paper", 409, "")),
    );

    expect(await importHit("t1", hit("pub-1"), client as never)).toBe(
      "already",
    );
  });

  it("fails on any other error", async () => {
    const client = writes(() =>
      Promise.reject(new ApiError("POST", "/paper", 500, "")),
    );

    await expect(
      importHit("t1", hit("pub-1"), client as never),
    ).rejects.toBeInstanceOf(ApiError);
  });
});
