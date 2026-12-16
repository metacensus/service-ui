import { ApiError, apiPrefix } from "@metacensus/library-api";
import { afterEach, describe, expect, it, vi } from "vitest";

import { apiClient, isUnserved, rateLimitMessage } from "./apiClient";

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

  const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

  it("waits out Retry-After, refreshes again and replays the request, keeping the session", async () => {
    vi.useFakeTimers();
    const calls: string[] = [];
    const refreshes = [
      json(429, { error: "", code: "rate_limited" }, { "Retry-After": "2" }),
      json(200, { token: "fresh", expiresIn: 300 }),
    ];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input);
      calls.push(`${path} ${new Headers(init?.headers).get("Authorization") ?? ""}`.trim());
      if (path === `${apiPrefix}/refresh`) return refreshes.shift()!;
      return new Headers(init?.headers).get("Authorization") === "Bearer fresh"
        ? json(200, { id: "7" })
        : json(401, { error: "", code: "unauthenticated" });
    });

    const self = apiClient.getSelf({});
    await vi.advanceTimersByTimeAsync(1_999);
    expect(calls.filter((call) => call.startsWith(`${apiPrefix}/refresh`))).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);

    await expect(self).resolves.toMatchObject({ id: "7" });
    expect(apiClient.token).toBe("fresh");
    expect(calls).toEqual([`${apiPrefix}/self`, `${apiPrefix}/refresh`, `${apiPrefix}/refresh`, `${apiPrefix}/self Bearer fresh`]);
  });

  it("keeps the session when the wait is too long, failing the request instead", async () => {
    // An hour on, so the session the test above recorded has expired.
    vi.useFakeTimers({ now: Date.now() + 3_600_000 });
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) =>
      String(input) === `${apiPrefix}/refresh`
        ? json(429, { error: "", code: "rate_limited" }, { "Retry-After": "3600" })
        : json(401, { error: "", code: "unauthenticated" })
    );
    await expect(apiClient.resume()).rejects.toMatchObject({ status: 429, retryAfter: 3600 });
  });

  it("names when to try again", () => {
    const limited = new ApiError("POST", "/login", 429, "", new Headers({ "Retry-After": "0" }));
    expect(rateLimitMessage(limited, "sign in")).toBe("Too many attempts to sign in: the rate limit is reached. Try again in 1 second.");
  });
});
