import { ApiError, apiPrefix } from "@metacensus/library-api";
import { afterEach, describe, expect, it, vi } from "vitest";

import { isUnserved, rateLimitMessage } from "./apiClient";

const answered = (status: number, code?: string) =>
  new ApiError("GET", "/x", status, code ? JSON.stringify({ error: "", code }) : "");

describe("isUnserved", () => {
  it.each([
    ["a bare 501", answered(501), false, true],
    ["a 503 coded unavailable", answered(503, "unavailable"), false, true],
    ["a bare 503", answered(503), false, false],
    ["a 404", answered(404), false, false],
    ["a 404 on an unmounted route", answered(404), true, true],
    ["a 500", answered(500, "internal"), false, false],
    ["a 500 on an unmounted route", answered(500), true, false],
    ["an error that is not the API's", new Error("boom"), true, false],
  ])("reads %s", (_, error, unmounted, expected) => {
    expect(isUnserved(error, unmounted)).toBe(expected);
  });
});

describe("a refresh refused for rate", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** A fresh module, so no test inherits another's session. */
  const freshClient = async () => {
    vi.resetModules();
    return (await import("./apiClient")).apiClient;
  };

  const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
  const limited = (seconds: string) => json(429, { error: "", code: "rate_limited" }, { "Retry-After": seconds });

  /** The API: `/refresh` answers from `refreshes` in turn; anything else wants the fresh token. */
  const stubApi = (refreshes: Response[]) => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input);
      const auth = new Headers(init?.headers).get("Authorization");
      calls.push(`${path} ${auth ?? ""}`.trim());
      if (path === `${apiPrefix}/refresh`) return refreshes.shift()!;
      if (path === `${apiPrefix}/logout`) return json(200, {});
      return auth === "Bearer fresh" ? json(200, { id: "7" }) : json(401, { error: "", code: "unauthenticated" });
    });
    return calls;
  };

  it("waits out Retry-After, refreshes again and replays the request, keeping the session", async () => {
    const client = await freshClient();
    vi.useFakeTimers();
    const calls = stubApi([limited("2"), json(200, { token: "fresh", expiresIn: 300 })]);

    const self = client.getSelf({});
    await vi.advanceTimersByTimeAsync(1_999);
    expect(calls.filter((call) => call.startsWith(`${apiPrefix}/refresh`))).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);

    await expect(self).resolves.toMatchObject({ id: "7" });
    expect(client.token).toBe("fresh");
    expect(calls).toEqual([`${apiPrefix}/self`, `${apiPrefix}/refresh`, `${apiPrefix}/refresh`, `${apiPrefix}/self Bearer fresh`]);
  });

  it("shares one waiting refresh among concurrent requests", async () => {
    const client = await freshClient();
    vi.useFakeTimers();
    const calls = stubApi([limited("1"), json(200, { token: "fresh", expiresIn: 300 })]);

    const both = Promise.all([client.getSelf({}), client.getSelf({})]);
    await vi.advanceTimersByTimeAsync(1_000);

    await expect(both).resolves.toHaveLength(2);
    expect(calls.filter((call) => call === `${apiPrefix}/refresh`)).toHaveLength(2);
  });

  it("keeps the session when the wait is too long, failing the request instead", async () => {
    const client = await freshClient();
    stubApi([limited("3600")]);
    await expect(client.resume()).rejects.toMatchObject({ status: 429, retryAfter: 3600 });
  });

  it("stops waiting when the member logs out", async () => {
    const client = await freshClient();
    vi.useFakeTimers();
    const calls = stubApi([limited("60")]);

    const resumed = client.resume();
    const rejected = expect(resumed).rejects.toMatchObject({ status: 429 });
    await vi.advanceTimersByTimeAsync(0);
    await client.logout();
    await rejected;
    expect(calls).toEqual([`${apiPrefix}/refresh`, `${apiPrefix}/logout`]);
  });

  it("names when to try again", () => {
    const refused = new ApiError("POST", "/login", 429, "", new Headers({ "Retry-After": "0" }));
    expect(rateLimitMessage(refused, "sign in")).toBe("Too many attempts to sign in: the rate limit is reached. Try again in 1 second.");
  });
});
