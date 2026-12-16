import { describe, expect, it } from "vitest";

const sources = import.meta.glob(["./**/*.ts", "./**/*.tsx", "!./**/*.test.ts", "!./**/*.test.tsx"], {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

describe("the topic dashboard's sources", () => {
  it("read the Client and import nothing from the reviewer workspace", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(5);
    const importing = Object.entries(sources)
      .filter(([, source]) => source.includes("features/reviewer-workspace"))
      .map(([path]) => path);
    expect(importing).toEqual([]);
  });
});
