import { describe, expect, it } from "vitest";
import type { PdfAnchor } from "@metacensus/library-ui/pdf";
import { correctionPayload } from "./ActionControls";

const selection: PdfAnchor = {
  "@context": "http://www.w3.org/ns/anno.jsonld",
  type: "Annotation",
  target: {
    source: { sha256: "sha-main" },
    selector: [
      { type: "PdfQuadSelector", quads: [{ page: 2, points: [1, 2, 3, 2, 3, 4, 1, 4] }] },
      { type: "TextQuoteSelector", exact: "12 of 40 patients" },
    ],
  },
};
const time = "2026-12-14T09:00:00.000Z";

describe("correctionPayload", () => {
  it("cites the selected passage as the reviewer's selection", () => {
    expect(correctionPayload(12, " too high ", selection, "Ann", time)).toEqual({
      value: 12,
      note: "too high",
      evidence: { ...selection, body: { producer: "Ann", method: "select", time } },
    });
  });

  it("cites nothing without a selection or a reviewer", () => {
    expect(correctionPayload(12, "", null, "Ann", time)).toEqual({ value: 12 });
    expect(correctionPayload(12, "", selection, undefined, time)).toEqual({ value: 12 });
  });
});
