import { ApiError, Identifier_Scheme, type Publication } from "@metacensus/library-api";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { formatDateTime } from "@/lib/date";
import { apiClient } from "@/lib/apiClient";
import { PasskeyError } from "@/lib/passkey";
import { markSigned, nextWrite, setSigningPhase, useSigningPhase } from "@/lib/signingActivity";
import { type HitRow, hitKey, hitsQuery, hitsSummary, importHit, importRun } from "./hits";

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

describe("importRun", () => {
  /** Three hits, each found by an identifier of its own. */
  const hits = [1, 2, 3].map((n) => {
    const found = hit(`pub-${n}`);
    return { ...found, publication: { ...found.publication, identifiers: [{ scheme: Identifier_Scheme.Pmid, value: String(n) }] } };
  });
  const taken = (outcomes: (Error | "added" | "already")[]) => {
    let next = 0;
    return writes(async () => {
      const outcome = outcomes[next++];
      if (outcome === "already") throw new ApiError("POST", "/paper", 409, "");
      // The device signed the paper; what the topic answers comes after.
      markSigned();
      if (outcome instanceof Error) throw outcome;
      return {};
    });
  };

  it("counts what the topic took and held, and leaves nothing to try again", async () => {
    const reported = vi.fn();

    const { progress, left } = await importRun("t1", hits, reported, taken(["added", "already", "added"]) as never);

    expect(progress).toMatchObject({ done: 3, of: 3, added: 2, already: 1, failed: 0 });
    expect(left).toEqual([]);
    expect(reported).toHaveBeenLastCalledWith(progress);
  });

  it("keeps the first failure's words and the failed papers, and goes on", async () => {
    const { progress, left } = await importRun(
      "t1",
      hits,
      () => {},
      taken([new ApiError("POST", "/paper", 500, "first"), "added", new PasskeyError("failed")]) as never
    );

    expect(progress).toMatchObject({ done: 3, added: 1, failed: 2 });
    expect(progress.error).toBe("Your signature was made, but the paper was not saved. Check your details and try again.");
    expect(left).toEqual([hitKey(hits[0]), hitKey(hits[2])]);
  });

  it("ends the run at a dismissed prompt, saying how many were added and leaving that paper and the rest", async () => {
    const { progress, left } = await importRun(
      "t1",
      hits,
      () => {},
      taken(["added", new PasskeyError("cancelled"), "added"]) as never
    );

    expect(progress).toMatchObject({ done: 1, of: 3, added: 1, failed: 0 });
    expect(progress.choice).toBeInstanceOf(PasskeyError);
    expect(left).toEqual([hitKey(hits[1]), hitKey(hits[2])]);
  });
});

describe("importRun's failure words", () => {
  const hit1 = hit("pub-1");

  it("says a signature was made when the topic refused the paper after it", async () => {
    const client = writes(async () => {
      markSigned();
      throw new ApiError("POST", "/paper", 500, "");
    });

    const { progress } = await importRun("t1", [hit1], () => {}, client as never);

    expect(progress.error).toBe("Your signature was made, but the paper was not saved. Check your details and try again.");
  });

  it("says no signature was made when the paper failed before the device was asked, like a publication that does not resolve", async () => {
    const client = writes(
      async () => ({}),
      () => Promise.reject(new ApiError("POST", "/publication", 404, ""))
    );

    const { progress } = await importRun("t1", [{ ...hit1, publication: { ...hit1.publication, id: "" } }], () => {}, client as never);

    expect(client.createPaper).not.toHaveBeenCalled();
    expect(progress.error).toBe("The paper was not saved. No paper with that identifier.");
  });

  it("goes back to waiting for each paper's prompt, and not signed, as the one before left it", async () => {
    const phases: string[] = [];
    const phase = () =>
      renderToStaticMarkup(createElement(() => createElement("i", null, useSigningPhase()))).replace(/<\/?i>/g, "");
    const client = writes(async () => {
      phases.push(phase());
      markSigned();
      setSigningPhase("signed");
      return {};
    });

    await importRun("t1", [1, 2, 3].map((n) => ({ ...hit1, publication: { ...hit1.publication, identifiers: [{ scheme: Identifier_Scheme.Pmid, value: String(n) }] } })), () => {}, client as never);

    expect(phases).toEqual(["idle", "idle", "idle"]);
  });
});
