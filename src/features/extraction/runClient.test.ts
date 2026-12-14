import { afterEach, beforeEach, expect, it, vi } from "vitest";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("window", { location: { pathname: "/topics", assign: vi.fn() } });
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

it("refreshes the session and retries a run read that answers 401, then returns its result", async () => {
  fetchMock.mockImplementation(async (url, init) => {
    if (url === "/metacensus/api/v1/refresh")
      return new Response(JSON.stringify({ token: "fresh", expiresIn: 900, refreshToken: "" }), { status: 200 });
    const bearer = new Headers(init?.headers).get("Authorization");
    return bearer === "Bearer fresh"
      ? new Response(JSON.stringify({ items: [{ id: "run-1" }] }), { status: 200 })
      : new Response("", { status: 401 });
  });
  const { runClient } = await import("./runApi/client");
  const runs = await runClient.listRuns({ topicId: "t1" });
  expect(runs.map((r) => r.id)).toEqual(["run-1"]);
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
    "/metacensus/api/v1/topic/t1/run",
    "/metacensus/api/v1/refresh",
    "/metacensus/api/v1/topic/t1/run",
  ]);
});
