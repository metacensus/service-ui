import type { Run } from "@metacensus/library-api";
import { describe, expect, it } from "vitest";
import { runSearch, selectRun } from "./selectedRun";

const runs = [
  { id: "older", recorded: "2026-01-01T00:00:00Z" },
  { id: "newer", recorded: "2026-02-01T00:00:00Z" },
] as Run[];

describe("selectRun", () => {
  it("takes the run the search names", () => expect(selectRun(runs, "older")?.id).toBe("older"));
  it("takes the newest when none is named", () => expect(selectRun(runs, null)?.id).toBe("newer"));
  it("is null for a run the topic lacks", () => expect(selectRun(runs, "gone")).toBeNull());
  it("is null for a topic without runs", () => expect(selectRun([], null)).toBeNull());
});

describe("runSearch", () => {
  it("carries a named run", () => expect(runSearch("a b")).toBe("?run=a%20b"));
  it("is empty for the latest", () => expect(runSearch()).toBe(""));
});
