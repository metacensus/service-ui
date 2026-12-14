import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime } from "./date";

describe("date", () => {
  it("shows a moment as the local date, not the UTC one", () => {
    const iso = "2026-12-13T23:30:00Z";
    const local = new Date(iso);
    expect(formatDate(iso)).toBe(
      new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(local)
    );
    expect(formatDate(iso)).toContain(String(local.getFullYear()));
  });

  it("adds the time", () => {
    expect(formatDateTime("2026-12-13T21:35:46Z")).toMatch(/\d{1,2}:\d{2}/);
  });
});
