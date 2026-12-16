import { ApiError, Identifier_Scheme, type Publication } from "@metacensus/library-api";
import { describe, expect, it, vi } from "vitest";
import { formatDateTime } from "@/lib/date";
import { apiClient } from "@/lib/apiClient";
import { type HitRow, hitsQuery, hitsSummary, importHit } from "./hits";

const publication = (id: string): Publication => ({
  id,
  identifiers: [
    { scheme: Identifier_Scheme.Doi, value: "10.1000/xyz123" },
    { scheme: Identifier_Scheme.Pmid, value: "12345678" },
  ],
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

const writes = (
  paper: () => Promise<unknown> = () => Promise.resolve({}),
  resolve: () => Promise<Publication> = () => Promise.resolve(publication("pub-new")),
) => ({
  unsigned: { createPublication: vi.fn(resolve) },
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

  it("resolves a provider's record by its PMID first, then adds its paper", async () => {
    const client = writes();

    expect(await importHit("t1", hit(""), client as never)).toBe("added");
    expect(client.unsigned.createPublication).toHaveBeenCalledWith({
      identifier: { scheme: Identifier_Scheme.Pmid, value: "12345678" },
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

  it.each([
    [404, "No paper with that identifier."],
    [503, "The resolver can't be reached. Try again."],
  ])("says why a %i resolved nothing, and adds no paper", async (status, reason) => {
    const client = writes(undefined, () =>
      Promise.reject(new ApiError("POST", "/publication", status, "")),
    );

    await expect(importHit("t1", hit(""), client as never)).rejects.toThrow(reason);
    expect(client.createPaper).not.toHaveBeenCalled();
  });
});

describe("hitsQuery", () => {
  it("reads a HitList: the hits with a publication, and when PubMed was searched", async () => {
    const searched = "2026-12-15T15:00:00Z";
    vi.spyOn(apiClient.unsigned, "listHits").mockResolvedValue({
      items: [hit("pub-1"), { paperId: "p1" }],
      searched,
    });

    const data = await hitsQuery("t1", "sleep").queryFn!({} as never);

    expect(data.rows).toEqual([hit("pub-1")]);
    expect(data.searched).toBe(searched);
  });
});

describe("hitsSummary", () => {
  it("says when PubMed was searched", () => {
    const searched = "2026-12-15T15:00:00Z";

    expect(hitsSummary(12, 2, searched)).toBe(
      `12 hits, 2 already in the topic. PubMed searched ${formatDateTime(searched)}.`,
    );
  });

  it("omits the search time when the answer has none", () => {
    expect(hitsSummary(1, 0)).toBe("1 hit.");
  });
});
