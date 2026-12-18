import { ApiError } from "@metacensus/library-api";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/lib/apiClient";
import queryClient from "@/lib/queryClient";
import { gateKeys } from "./secondKey";

const keys = (items: number) => Array.from({ length: items }, (_, i) => ({ id: `key:${i}` }));
const listing = (items: number) => vi.spyOn(apiClient, "listKeys").mockResolvedValue(keys(items) as never);

beforeEach(() => {
  vi.restoreAllMocks();
  queryClient.clear();
});

describe("gateKeys", () => {
  it("sends an account with no listed key from any page to the step", async () => {
    listing(0);
    await expect(gateKeys("/topics")).rejects.toMatchObject({ options: { to: "/second-key" } });
  });

  it("lets the step show to an account with no listed key", async () => {
    listing(0);
    await expect(gateKeys("/second-key")).resolves.toBeUndefined();
  });

  it("sends an account with a listed key from the step to the dashboard, and lets other pages show", async () => {
    listing(1);
    await expect(gateKeys("/second-key")).rejects.toMatchObject({ options: { to: "/dashboard" } });
    await expect(gateKeys("/topics")).resolves.toBeUndefined();
  });

  it("sends an account whose keys cannot be read to the step, and lets the step show", async () => {
    vi.spyOn(apiClient, "listKeys").mockRejectedValue(new ApiError("GET", "/self/key", 403, "no"));
    await expect(gateKeys("/topics")).rejects.toMatchObject({ options: { to: "/second-key" } });
    await expect(gateKeys("/second-key")).resolves.toBeUndefined();
  });

  it("reads the keys once across navigations", async () => {
    const list = listing(1);
    await gateKeys("/topics");
    await gateKeys("/contributors");
    expect(list).toHaveBeenCalledOnce();
  });
});


describe("gateKeys carries the destination", () => {
  it("sends an account with no listed key to the step with the page it asked for", async () => {
    listing(0);
    await expect(gateKeys("/device/approve", "/device/approve#BCDFGHJK")).rejects.toMatchObject({
      options: { to: "/second-key", search: { redirect: "/device/approve#BCDFGHJK" } },
    });
  });
});
