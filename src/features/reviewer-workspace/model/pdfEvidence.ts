import type { Resolution } from "@metacensus/library-ui";
import {
  quadsFromFractions,
  type PdfAnchor,
  type PdfMark,
  type PdfTarget,
} from "@metacensus/library-ui/pdf";
import type { PdfFile } from "../data/pdfFile";
import type { ProvSource, ResolutionKind } from "../types";

/** What the reader shows for one cited source: how it lands, its marks, and
 *  where the paper opens. */
export type PdfEvidence = {
  resolution: Resolution;
  marks: PdfMark[];
  target?: PdfTarget;
};

export const CITED_MARK = "cited";

const RESOLUTION: Record<ResolutionKind, Resolution> = {
  exact: "exact",
  partial_quote: "approximate",
  table_region: "approximate",
  page_only: "page",
  not_resolved_for_demo: "page",
};

/**
 * The export's highlight, page fractions of the displayed page, as one mark
 * on the file in hand, measured on its own pages' geometry; the quote rides
 * along as a TextQuoteSelector. A page-only source, or one whose rects fall
 * on no page of the file, opens at its page with no mark.
 */
export function pdfEvidence(
  source: ProvSource | null,
  file: Pick<PdfFile, "sha256" | "pages">
): PdfEvidence {
  const highlight = source?.highlight ?? [];
  const page =
    highlight.find((entry) => entry.rects.length > 0)?.page ??
    highlight[0]?.page;
  const pageOnly: PdfEvidence =
    page === undefined
      ? { resolution: "missing", marks: [] }
      : { resolution: "page", marks: [], target: { page } };
  const resolution = source?.resolution
    ? RESOLUTION[source.resolution]
    : "approximate";
  if (resolution === "page") return pageOnly;

  const quads = highlight.flatMap(({ page, rects }) => {
    const geometry = file.pages[page - 1];
    if (!geometry || rects.length === 0) return [];
    return quadsFromFractions(rects, geometry).map((points) => ({
      page,
      points,
    }));
  });
  if (quads.length === 0) return pageOnly;

  const quote = source?.quote.trim();
  const anchor: PdfAnchor = {
    "@context": "http://www.w3.org/ns/anno.jsonld",
    type: "Annotation",
    target: {
      source: { sha256: file.sha256 },
      selector: [
        { type: "PdfQuadSelector", quads },
        ...(quote ? [{ type: "TextQuoteSelector" as const, exact: quote }] : []),
      ],
    },
  };
  return {
    resolution,
    marks: [
      {
        id: CITED_MARK,
        anchor,
        label: quote ? `Cited passage: ${quote}` : "Cited region",
        look: resolution === "exact" ? "fill" : "dashed",
      },
    ],
    target: { mark: CITED_MARK },
  };
}
