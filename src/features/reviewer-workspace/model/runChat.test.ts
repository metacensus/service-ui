import { Provenance_Act, type Provenance, type RunChatMessage_Proposal } from "@metacensus/library-api";
import { describe, expect, it } from "vitest";
import type { Removal } from "@/features/extraction";
import { appliedList, proposalChanges, proposalState } from "./runChat";

const NOW = new Date("2026-12-05T10:00:00Z");
const act = (userId: string, kind: Provenance_Act, time: string): Provenance => ({
  producer: { userId, runId: "", role: "", tool: "" },
  act: kind,
  method: "read",
  note: "",
  time,
});

const held = (paperId: string, why: string): Removal => ({
  paperId,
  why,
  acts: [act("u2", Provenance_Act.Confirmed, "2026-12-01T09:00:00Z")],
});
const suggested = (paperId: string, why: string): Removal => ({
  paperId,
  why,
  acts: [act("u1", Provenance_Act.Produced, "2026-12-05T09:00:00Z")],
});

const HELD = [held("p2", "A letter, not a study"), held("p5", "Duplicate cohort")];

/** Keeps p2, puts p5 back, and removes p8 and p9. */
const PROPOSAL: RunChatMessage_Proposal = {
  baseRevision: 3,
  removed: [HELD[0]!, suggested("p8", "Wrong population"), suggested("p9", "No outcome of interest")],
};

describe("what a proposal changes", () => {
  it("lists the papers newly removed with the agent's reasons, and the papers put back", () => {
    const changes = proposalChanges(PROPOSAL, HELD);
    expect(changes.removed.map((r) => [r.paperId, r.why, r.changed])).toEqual([
      ["p8", "Wrong population", false],
      ["p9", "No outcome of interest", false],
    ]);
    expect(changes.putBack).toEqual([HELD[1]]);
  });

  it("does not list a removal it restates as held", () => {
    expect(proposalChanges({ baseRevision: 3, removed: HELD }, HELD)).toEqual({ removed: [], putBack: [] });
  });

  it("marks a held paper the agent gives another reason", () => {
    const changes = proposalChanges({ baseRevision: 3, removed: [suggested("p2", "Not a trial"), HELD[1]!] }, HELD);
    expect(changes.removed.map((r) => [r.paperId, r.changed])).toEqual([["p2", true]]);
  });
});

describe("a proposal's state", () => {
  it("is open on the latest revision when it changes something", () => {
    expect(proposalState(PROPOSAL, { revision: 3, removed: HELD })).toBe("open");
  });

  it("is unchanged when it changes nothing", () => {
    expect(proposalState({ baseRevision: 3, removed: HELD }, { revision: 3, removed: HELD })).toBe("unchanged");
  });

  it("is stale once the version has moved, and offers no Apply", () => {
    expect(proposalState(PROPOSAL, { revision: 4, removed: HELD })).toBe("stale");
  });

  it("is stale, not applied, when the version moved twice, even to the proposed list", () => {
    const saved = appliedList(PROPOSAL, HELD, "u1", NOW);
    expect(proposalState(PROPOSAL, { revision: 5, removed: saved })).toBe("stale");
  });

  it("is applied once the version holds what it proposes", () => {
    const saved = appliedList(PROPOSAL, HELD, "u1", NOW);
    expect(proposalState(PROPOSAL, { revision: 4, removed: saved })).toBe("applied");
  });
});

describe("applying a proposal", () => {
  it("leaves held removals untouched, puts back what it leaves out, and adds the member's Confirmed act after the agent's Produced one", () => {
    const before = JSON.stringify(HELD);
    const list = appliedList(PROPOSAL, HELD, "u1", NOW);
    expect(list.map((r) => r.paperId)).toEqual(["p2", "p8", "p9"]);
    expect(list[0]).toBe(HELD[0]);
    expect(JSON.stringify(HELD)).toBe(before);
    expect(list[1]!.acts.map((a) => [a.act, a.producer?.userId])).toEqual([
      [Provenance_Act.Produced, "u1"],
      [Provenance_Act.Confirmed, "u1"],
    ]);
    expect(list[1]!.acts[1]).toEqual(act("u1", Provenance_Act.Confirmed, NOW.toISOString()));
  });
});
