/** The PubMed fields the builder offers, each with its search tag; All fields has none. */
export const FIELDS = [
  { value: "all", label: "All fields", tag: "" },
  { value: "ti", label: "Title", tag: "ti" },
  { value: "tiab", label: "Title/Abstract", tag: "tiab" },
  { value: "au", label: "Author", tag: "au" },
  { value: "ta", label: "Journal", tag: "ta" },
  { value: "mh", label: "MeSH terms", tag: "mh" },
] as const;

export type Field = (typeof FIELDS)[number]["value"];

export const OPERATORS = ["AND", "OR", "NOT"] as const;

export type Operator = (typeof OPERATORS)[number];

/** One field's clause, `(sleep[ti])`; null when the text is empty. */
export function fieldClause(field: Field, text: string): string | null {
  const words = text.trim();
  if (!words) return null;
  const { tag } = FIELDS.find((f) => f.value === field) ?? FIELDS[0];
  return tag ? `(${words}[${tag}])` : `(${words})`;
}

/** Before and after every publication date PubMed holds: an open end of a range. */
const EARLIEST = "1000/01/01";
const LATEST = "3000/12/31";

/** A `type=date` input's `YYYY-MM-DD` as PubMed writes a date, `YYYY/MM/DD`. */
const pubmedDate = (isoDate: string) => isoDate.replaceAll("-", "/");

/**
 * A publication-date range from two `type=date` values, either end open when
 * empty: `("2020/01/01"[dp] : "3000/12/31"[dp])`. Null when both are empty.
 */
export function dateClause(from: string, to: string): string | null {
  if (!from && !to) return null;
  const start = from ? pubmedDate(from) : EARLIEST;
  const end = to ? pubmedDate(to) : LATEST;
  return `("${start}"[dp] : "${end}"[dp])`;
}

/**
 * The term with a clause joined by an operator. PubMed reads Boolean
 * operators left to right, so each join applies to all that comes before it.
 */
export function joinClause(
  term: string,
  operator: Operator,
  clause: string,
): string {
  const before = term.trim();
  return before ? `${before} ${operator} ${clause}` : clause;
}
