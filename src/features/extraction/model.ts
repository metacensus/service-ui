import type { PdfAnchor } from "@metacensus/library-ui/pdf";

/** One element's value and the passages it was read from, as the analysis
 *  page reads it. `values` holds one string for every type but Checkbox, which
 *  holds its checked options' values; a Date is `yyyy-mm-dd`. */
export type ExtractionValue = {
  elementId: string;
  values: string[];
  evidence: PdfAnchor[];
};
