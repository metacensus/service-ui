import type { Author, PublicationCreateRequest } from "@metacensus/library-api";

/** An author as citation lists name one: a group by its name, a person as given then family. */
export const authorName = ({ literal, given, family }: Author): string =>
  literal || [given, family].filter(Boolean).join(" ");

/** The first `max` authors, then "et al." for the rest. */
export function authorsLine(authors: Author[], max = 3): string {
  const names = authors.map(authorName).filter(Boolean);
  return names.length > max ? `${names.slice(0, max).join(", ")}, et al.` : names.join(", ");
}

/**
 * The lookup a "DOI or PMID" entry asks for: digits, or `PMID` and digits, are a PMID;
 * anything else is a DOI, without a `doi:` or resolver prefix. Null when empty.
 */
export function lookupOf(entry: string): PublicationCreateRequest | null {
  const text = entry.trim();
  if (!text) return null;
  const pmid = /^(?:pmid:?\s*)?(\d+)$/i.exec(text);
  if (pmid) return { doi: "", pmid: pmid[1] };
  const doi = text.replace(/^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)/i, "");
  return { doi, pmid: "" };
}
