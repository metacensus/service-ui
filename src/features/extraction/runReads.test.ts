import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "../..");
const OWNER = join(__dirname, "/");
const ROUTE = /apiClient(?:\.unsigned)?\.(listRuns|listResults|getResult|listReviewSets|listJudgments|getApprovedRun|updateApprovedRun)\(/;

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });

describe("a run's reads", () => {
  it("call the run's routes only from @/features/extraction", () => {
    const outside = sources(SRC)
      .filter((path) => !path.startsWith(OWNER))
      .flatMap((path) =>
        readFileSync(path, "utf8")
          .split("\n")
          .flatMap((line, i) => (ROUTE.test(line) ? [`${relative(SRC, path)}:${i + 1}`] : [])),
      );
    expect(outside).toEqual([]);
  });
});
