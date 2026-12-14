import type { Evidence, Place } from "@metacensus/library-ui";
import { ApiError } from "@metacensus/library-api";
import type { RunReader } from "./runApi/client";
import {
  ResultEvidence_Kind,
  Value_Kind,
  type Result,
  type ReviewItem,
  type Run,
  type Value,
} from "./runApi/run";

/** One run's results for one paper, and the review items that bear on it. */
export type RunResultsData = {
  run: Run;
  /** Absent when the run holds no result for the paper. */
  result: Result | undefined;
  items: ReviewItem[];
};

/** The topic's latest run, read for one paper; `undefined` when the topic has no run. */
export async function readRunResults(
  reader: RunReader,
  topicId: string,
  paperId: string,
): Promise<RunResultsData | undefined> {
  const runs = await reader.listRuns({ topicId });
  const run = runs.reduce<Run | undefined>(
    (latest, r) => (latest === undefined || Date.parse(r.recorded ?? "") > Date.parse(latest.recorded ?? "") ? r : latest),
    undefined,
  );
  if (!run) return undefined;
  const [results, sets] = await Promise.all([
    reader.listResults({ topicId, runId: run.id, paperId }),
    reader.listReviewSets({ topicId, runId: run.id }),
  ]);
  return {
    run,
    result: results[0],
    // An item with no paper spans papers, and bears on every one.
    items: sets.flatMap((s) => s.reviewItems).filter((i) => i.paperId === paperId || i.paperId === ""),
  };
}

/** The run routes answer 501 `unimplemented` until a backend serves them, 503 `unavailable` when its store is out. */
export const runResultsUnavailable = (error: unknown) =>
  error instanceof ApiError && (error.status === 501 || error.status === 503);

/** A value as a reader says it. */
export function valueText(v: Value): string {
  switch (v.kind) {
    case Value_Kind.Text:
      return v.text;
    case Value_Kind.Number:
      return v.number;
    case Value_Kind.Flag:
      return v.flag ? "Yes" : "No";
    case Value_Kind.Term:
      return v.term?.printed || v.term?.id || "";
    case Value_Kind.Quantity:
      return [v.quantity?.asPrinted, v.quantity?.scale].filter(Boolean).join(" ");
    case Value_Kind.Missing:
      return `Missing: ${v.missing.replaceAll("_", " ")}`;
    default:
      return "";
  }
}

export const cellSubject = (rowKey: string, field: string) => `cell:${rowKey}:${field}`;
export const itemSubject = (key: string) => `item:${key}`;

/**
 * The paper's evidence as library-ui's `Evidence`, built at read time: one Place per
 * result evidence, one Subject per cell and per review item, linked by evidence key. The
 * run's text is the engine's rendering of the paper, so a place holds its quote and no
 * anchor.
 */
export function runEvidence(
  data: RunResultsData,
  paper: { id: string; title: string },
): Evidence {
  const sha256 = data.run.papers.find((p) => p.paperId === paper.id)?.inputSha256 || paper.id;
  const places: Place[] = (data.result?.evidence ?? []).map((e) =>
    e.kind === ResultEvidence_Kind.Quote
      ? { id: e.key, source: sha256, quote: e.text }
      : { id: e.key, source: sha256, describes: [e.ref, e.at, e.text].filter(Boolean).join(", ") },
  );
  const known = new Set(places.map((p) => p.id));
  const evidence: Evidence = {
    sources: [{ sha256, title: paper.title, cite: paper.title }],
    places,
    subjects: [],
    links: [],
  };
  const add = (id: string, text: string, label: string | undefined, keys: string[]) => {
    evidence.subjects.push({ id, text, label });
    for (const key of keys) if (known.has(key)) evidence.links.push({ subject: id, place: key });
  };
  for (const row of data.result?.rows ?? [])
    for (const cell of row.cells)
      add(cellSubject(row.key, cell.field), cell.values.map(valueText).join(", "), cell.field, cell.evidenceKeys);
  for (const item of data.items) add(itemSubject(item.key), item.summary, item.kind, item.evidenceKeys);
  return evidence;
}
