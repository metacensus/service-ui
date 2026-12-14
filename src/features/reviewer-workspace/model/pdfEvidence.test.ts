import { describe, expect, it } from "vitest";
import type { ProvSource } from "../types";
import { CITED_MARK, pdfEvidence } from "./pdfEvidence";

const letter = { view: [0, 0, 612, 792], rotate: 0 };
const file = { sha256: "abc", pages: [letter, letter] };
const rect = { x: 0.25, y: 0.5, w: 0.5, h: 0.25 };

const source = (overrides: Partial<ProvSource>): ProvSource => ({
  quote: "12 of 40 patients",
  location: "sections/results.md",
  page: 7,
  highlight: [{ page: 2, rects: [rect] }],
  ...overrides,
});

describe("pdfEvidence", () => {
  it("marks an exact source's rects on its page, with its quote, on the file in hand", () => {
    const { resolution, marks, target } = pdfEvidence(
      source({ resolution: "exact" }),
      file
    );

    expect(resolution).toBe("exact");
    expect(target).toEqual({ mark: CITED_MARK });
    expect(marks).toEqual([
      {
        id: CITED_MARK,
        label: "Cited passage: 12 of 40 patients",
        look: "fill",
        anchor: {
          "@context": "http://www.w3.org/ns/anno.jsonld",
          type: "Annotation",
          target: {
            source: { sha256: "abc" },
            selector: [
              {
                type: "PdfQuadSelector",
                quads: [
                  { page: 2, points: [153, 198, 459, 198, 459, 396, 153, 396] },
                ],
              },
              { type: "TextQuoteSelector", exact: "12 of 40 patients" },
            ],
          },
        },
      },
    ]);
  });

  it.each(["partial_quote", "table_region"] as const)(
    "marks a %s source as approximate",
    (kind) => {
      const { resolution, marks } = pdfEvidence(
        source({ resolution: kind }),
        file
      );

      expect(resolution).toBe("approximate");
      expect(marks.map(({ look }) => look)).toEqual(["dashed"]);
    }
  );

  it.each(["page_only", "not_resolved_for_demo"] as const)(
    "opens a %s source at its page, with no mark",
    (kind) => {
      expect(pdfEvidence(source({ resolution: kind }), file)).toEqual({
        resolution: "page",
        marks: [],
        target: { page: 2 },
      });
    }
  );

  it("measures rects on a rotated page as fractions of the page as displayed", () => {
    const rotated = { sha256: "abc", pages: [letter, { ...letter, rotate: 90 }] };

    const [mark] = pdfEvidence(source({ resolution: "exact" }), rotated).marks;

    expect(mark.anchor.target.selector[0]).toEqual({
      type: "PdfQuadSelector",
      quads: [{ page: 2, points: [459, 198, 459, 594, 306, 594, 306, 198] }],
    });
  });

  it("opens at the page when the rects fall on no page of the file", () => {
    const short = { sha256: "abc", pages: [letter] };

    expect(pdfEvidence(source({ resolution: "exact" }), short)).toEqual({
      resolution: "page",
      marks: [],
      target: { page: 2 },
    });
  });

  it("marks a source with no resolution as approximate", () => {
    expect(pdfEvidence(source({}), file).resolution).toBe("approximate");
  });

  it("names a region with no quote by what it is", () => {
    const [mark] = pdfEvidence(source({ quote: " " }), file).marks;

    expect(mark.label).toBe("Cited region");
    expect(mark.anchor.target.selector).toHaveLength(1);
  });

  it("has nowhere to open for no source", () => {
    expect(pdfEvidence(null, file)).toEqual({
      resolution: "missing",
      marks: [],
    });
  });
});
