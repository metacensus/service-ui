import type { PdfAnchor } from "@metacensus/library-ui/pdf";
import type { TextQuoteSelector } from "@metacensus/library-ui/pdf/anchor";

// These shapes mirror the contract's `Protocol` and `ExtractionValue`
// (metacensus/library-api#209, #198) until the package serves them; #68 swaps
// them for its types.

/** What a field asks for. */
export type ElementType = "Text" | "Textarea" | "Number" | "Date" | "Radio" | "Checkbox";

/** One choice of a Radio or Checkbox element: `name` is read, `value` stored. */
export type ProtocolOption = { name: string; value: string };

/** One field an extractor fills in for each paper. */
export type ProtocolElement = {
  elementId: string;
  type: ElementType;
  /** The field's key in an export. */
  name: string;
  label: string;
  placeholder: string;
  required: boolean;
  /** A Radio's or Checkbox's choices; empty for any other type. */
  options: ProtocolOption[];
};

export type ProtocolSection = {
  sectionId: string;
  title: string;
  elements: ProtocolElement[];
};

/** A topic's protocol: the form its extraction fills in for each paper. */
export type Protocol = {
  protocolId: string;
  topicId: string;
  sections: ProtocolSection[];
};

/** One element's value and the passages it was read from. `values` holds one
 *  string for every type but Checkbox, which holds its checked options'
 *  values; a Date is `yyyy-mm-dd`. */
export type ExtractionValue = {
  elementId: string;
  values: string[];
  evidence: PdfAnchor[];
};

const empty = (elementId: string): ExtractionValue => ({ elementId, values: [], evidence: [] });

export const valueOf = (values: ExtractionValue[], elementId: string): ExtractionValue =>
  values.find((value) => value.elementId === elementId) ?? empty(elementId);

const filled = (value: ExtractionValue) => value.values.some((v) => v.trim() !== "");

// Replaces one element's value, dropping it once it holds neither a value nor
// evidence, so an untouched element and a cleared one read alike. A blank
// value is kept, so a field being typed into keeps what it shows.
function update(
  values: ExtractionValue[],
  elementId: string,
  change: (value: ExtractionValue) => ExtractionValue,
): ExtractionValue[] {
  const next = change(valueOf(values, elementId));
  const kept = next.values.length > 0 || next.evidence.length > 0;
  if (!values.some((value) => value.elementId === elementId))
    return kept ? [...values, next] : values;
  return values.flatMap((value) =>
    value.elementId !== elementId ? [value] : kept ? [next] : [],
  );
}

export const setValues = (values: ExtractionValue[], elementId: string, strings: string[]) =>
  update(values, elementId, (value) => ({ ...value, values: strings }));

const targetOf = (anchor: PdfAnchor) => JSON.stringify(anchor.target);
const sameTarget = (a: PdfAnchor, b: PdfAnchor) => targetOf(a) === targetOf(b);

/** Adds a passage to an element's evidence, once. */
export const cite = (values: ExtractionValue[], elementId: string, anchor: PdfAnchor) =>
  update(values, elementId, (value) =>
    value.evidence.some((cited) => sameTarget(cited, anchor))
      ? value
      : { ...value, evidence: [...value.evidence, anchor] },
  );

export const uncite = (values: ExtractionValue[], elementId: string, index: number) =>
  update(values, elementId, (value) => ({
    ...value,
    evidence: value.evidence.filter((_, at) => at !== index),
  }));

/** The required elements with no value, in the protocol's order. */
export const missing = (protocol: Protocol, values: ExtractionValue[]): ProtocolElement[] =>
  protocol.sections
    .flatMap((section) => section.elements)
    .filter((element) => element.required && !filled(valueOf(values, element.elementId)));

/** A citation's id, as a mark and a place: its element and its target, which
 *  `cite` holds unique within the element. */
export const citationId = (elementId: string, anchor: PdfAnchor) =>
  `${elementId}#${targetOf(anchor)}`;

export const quoteOf = (anchor: PdfAnchor) =>
  anchor.target.selector.find(
    (selector): selector is TextQuoteSelector => selector.type === "TextQuoteSelector",
  )?.exact;
