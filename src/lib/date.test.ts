import { afterEach, describe, expect, it, vi } from "vitest";

const zone = process.env.TZ;
afterEach(() => {
  process.env.TZ = zone;
  vi.resetModules();
});

const load = async (tz: string) => {
  process.env.TZ = tz;
  vi.resetModules();
  return import("./date");
};

describe("date", () => {
  it("shows a moment on the local day, not the UTC one", async () => {
    const { formatDate } = await load("America/Denver");
    expect(formatDate("2026-12-14T03:00:00Z")).toContain("13");
    expect(formatDate("2026-12-14T03:00:00Z")).not.toContain("14");
  });

  it("adds the local time", async () => {
    const { formatDateTime } = await load("America/Denver");
    expect(formatDateTime("2026-12-14T03:35:00Z")).toContain("8:35");
  });
});
