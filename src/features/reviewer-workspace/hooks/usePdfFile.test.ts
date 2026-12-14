import { ApiError, apiPrefix } from "@metacensus/library-api";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/apiClient", async () => ({
  sessionHeaders: async () => ({}),
  is4xx: (error: unknown) => error instanceof ApiError && error.status >= 400 && error.status < 500,
}));

import { paperState } from "../model/reviewEvidence";
import { pdfFileQuery, pdfFileState } from "./usePdfFile";

const url = `${apiPrefix}/publication/p/file/f`;
const client = () => new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
const served = () => new Response("%PDF-1.4\n", { headers: { "content-type": "application/pdf" } });

/** The state the hook reads once the query at `url` has settled, over a file route answering `response`. */
async function settled(response: () => Response, queryClient = client()) {
  const fetchMock = vi.fn(async () => response());
  vi.stubGlobal("fetch", fetchMock);
  const result = await new QueryObserver(queryClient, pdfFileQuery(url)).refetch();
  return { state: pdfFileState(result), fetchMock, queryClient };
}

afterEach(() => vi.unstubAllGlobals());

describe("pdfFileState", () => {
  it("reads a 404 as missing", async () => {
    expect((await settled(() => new Response("", { status: 404 }))).state).toBe("missing");
  });

  it.each([403, 500])("reads a %i as failed, and reads again on a later mount", async (status) => {
    const { state, queryClient } = await settled(() => new Response("", { status }));
    expect(state).toBe("failed");

    const again = await settled(served, queryClient);
    expect(again.state).toMatchObject({ data: expect.any(Uint8Array) });
  });

  it("reads a file once for every page that asks", async () => {
    const { fetchMock, queryClient } = await settled(served);
    await queryClient.prefetchQuery(pdfFileQuery(url));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("paperState", () => {
  it("fails when the manifest fails, whatever the files say", () => {
    expect(paperState("error", false, ["missing"])).toBe("failed");
  });

  it("is missing only when every file is missing", () => {
    expect(paperState("ready", false, ["missing"])).toBe("missing");
    expect(paperState("ready", false, ["missing", "failed"])).toBe("failed");
    expect(paperState("pending", false, [])).toBe("loading");
  });
});
