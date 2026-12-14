import { type Identifier, Identifier_Scheme } from "@metacensus/library-api";

/** Each scheme as a reader knows it. */
export const schemeLabels: Record<Exclude<Identifier_Scheme, Identifier_Scheme.Unspecified>, string> = {
  [Identifier_Scheme.Doi]: "DOI",
  [Identifier_Scheme.Pmid]: "PMID",
  [Identifier_Scheme.Pmcid]: "PMCID",
  [Identifier_Scheme.Arxiv]: "arXiv",
  [Identifier_Scheme.Isbn]: "ISBN",
  [Identifier_Scheme.Handle]: "Handle",
};

/** A work's identifiers on one line: "DOI 10.1000/xyz123 · PMID 31452104". */
export const identifiersLine = (identifiers: Identifier[]): string =>
  identifiers
    .flatMap(({ scheme, value }) =>
      scheme === Identifier_Scheme.Unspecified ? [] : [`${schemeLabels[scheme]} ${value}`]
    )
    .join(" · ");
