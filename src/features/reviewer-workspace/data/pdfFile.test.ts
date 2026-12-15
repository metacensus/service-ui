import { apiPrefix } from "@metacensus/library-api";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/apiClient", () => ({
  sessionHeaders: async () => ({ Authorization: "Bearer the-token" }),
}));

import { fetchPdfFile } from "./pdfFile";

const fetchMock = vi.fn<typeof fetch>(
  async () => new Response("%PDF-1.4\n", { headers: { "content-type": "application/pdf" } })
);
const authorizationSent = () =>
  new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get("Authorization");

afterEach(() => {
  fetchMock.mockClear();
  vi.unstubAllGlobals();
});

describe("fetchPdfFile", () => {
  it("sends an API url the session's token", async () => {
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchPdfFile(`${apiPrefix}/publication/p/file/f`)).resolves.not.toBeNull();
    expect(authorizationSent()).toBe("Bearer the-token");
  });

  it("sends a url beside the API's, sharing its prefix, no token", async () => {
    vi.stubGlobal("fetch", fetchMock);

    await fetchPdfFile(`${apiPrefix}x/paper.pdf`);
    expect(authorizationSent()).toBeNull();
  });

  it("is null for a 404 and for a body that is not a PDF", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
    await expect(fetchPdfFile("/a.pdf")).resolves.toBeNull();
    vi.stubGlobal("fetch", async () => new Response("<html>", { headers: { "content-type": "text/html" } }));
    await expect(fetchPdfFile("/a.pdf")).resolves.toBeNull();
  });

  it.each([401, 403, 500])("throws on a %i", async (status) => {
    vi.stubGlobal("fetch", async () => new Response("", { status }));
    await expect(fetchPdfFile("/a.pdf")).rejects.toMatchObject({ status });
  });
});
