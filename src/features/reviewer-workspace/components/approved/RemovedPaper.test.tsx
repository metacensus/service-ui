import { Provenance_Act, type Provenance } from "@metacensus/library-api";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Removal } from "@/features/extraction";
import { RemovedPaper } from "./RemovedPaper";

const act = (userId: string, kind: Provenance_Act, time: string): Provenance => ({
  producer: { userId, runId: "", role: "", tool: "" },
  act: kind,
  method: "read",
  note: "",
  time,
});

const names: Record<string, string> = { u2: "Dana Ortiz", u3: "Sam Reyes" };
const nameOf = (id: string) => names[id] ?? id;
const show = (removal: Removal) => renderToStaticMarkup(<RemovedPaper removal={removal} nameOf={nameOf} onPutBack={async () => ({ ok: true })} />);

describe("a removed paper's detail", () => {
  it("shows who removed it, when and why, and offers Put back", () => {
    const html = show({ paperId: "p2", why: "A letter, not a study", acts: [act("u2", Provenance_Act.Confirmed, "2026-12-01T17:00:00Z")] });
    expect(html).toContain("Dana Ortiz removed it on Dec 1, 2026, 9:00 AM.");
    expect(html).toContain("A letter, not a study");
    expect(html).toContain("Put back");
  });

  it("says an agent suggested it when a Produced act precedes the member's", () => {
    const html = show({
      paperId: "p7",
      why: "Wrong population",
      acts: [act("agent", Provenance_Act.Produced, "2026-12-02T17:00:00Z"), act("u3", Provenance_Act.Confirmed, "2026-12-02T17:30:00Z")],
    });
    expect(html).toContain("An agent suggested removing it, and Sam Reyes confirmed on Dec 2, 2026, 9:30 AM.");
  });

  it("names no one it cannot", () => {
    expect(show({ paperId: "p1", why: "Off topic", acts: [] })).toContain("A member removed it.");
  });
});
