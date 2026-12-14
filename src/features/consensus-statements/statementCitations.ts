import type { PropCitation, VoteRecord } from "@metacensus/library-api";

/**
 * Votes' spans over a statement. Ranges are half-open [start, end) and may start at index 0.
 */
export function parseStatementCitation(
  value: unknown
): PropCitation | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  if (!("start" in value) || !("end" in value)) return undefined;

  const { start, end } = value;
  if (
    typeof start !== "number" ||
    typeof end !== "number" ||
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    end <= start
  ) {
    return undefined;
  }

  return { start, end };
}

export function citationsFromVotes(votes: readonly VoteRecord[]): PropCitation[] {
  return votes
    .flatMap((vote) => vote.citations ?? [])
    .flatMap((citation) => {
      const parsed = parseStatementCitation(citation);
      return parsed ? [parsed] : [];
    });
}

/**
 * Character offsets of the current selection within the element's text
 * content, clipped to the element: a drag often runs past its edge.
 */
export function selectionOffsetsWithin({
  element,
}: {
  element: HTMLElement;
}): PropCitation | undefined {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return undefined;

  const selected = selection.getRangeAt(0);
  if (!selected.intersectsNode(element)) return undefined;

  const within = document.createRange();
  within.selectNodeContents(element);
  if (selected.compareBoundaryPoints(Range.START_TO_START, within) > 0) {
    within.setStart(selected.startContainer, selected.startOffset);
  }
  if (selected.compareBoundaryPoints(Range.END_TO_END, within) < 0) {
    within.setEnd(selected.endContainer, selected.endOffset);
  }

  const preceding = document.createRange();
  preceding.selectNodeContents(element);
  preceding.setEnd(within.startContainer, within.startOffset);
  const start = preceding.toString().length;
  return parseStatementCitation({ start, end: start + within.toString().length });
}

export function excerptForCitation({
  statement,
  citation,
}: {
  statement: string;
  citation: PropCitation | undefined;
}): string {
  if (!citation) return "";
  return statement.substring(citation.start, citation.end);
}
