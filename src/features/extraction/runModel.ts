import type { Evidence, Place } from "@metacensus/library-ui";
import {
  ApiError,
  ResultEvidence_Kind,
  Value_Kind,
  type Client,
  type Result,
  type ResultCell,
  type ReviewItem,
  type ReviewSet,
  type Run,
  type UnsignedClient,
  type Value,
} from "@metacensus/library-api";

/** The `paperId` of the review set that holds the items spanning papers. */
const RUN_WIDE = "";

export type RunReader = Pick<Client, "listResults"> & {
  unsigned: Pick<UnsignedClient, "getResult">;
};

export type RunResultsData = {
  run: Run;
  result: Result | null;
  paperItems: ReviewItem[];
  runWideItems: ReviewItem[];
};

/** The run `runId` names, or without one the most recently recorded; `null` when there is no such run. */
export function selectRun(runs: Run[], runId?: string): Run | null {
  if (runId) return runs.find((r) => r.id === runId) ?? null;
  return runs.reduce<Run | null>(
    (latest, r) => (latest === null || Date.parse(r.recorded ?? "") > Date.parse(latest.recorded ?? "") ? r : latest),
    null,
  );
}

const recordedAt = (run: Run) => Date.parse(run.recorded ?? "") || 0;

/** The run picker's runs, each newest first: the named runs, then the earlier loads a raw archive path names. */
export function pickerRuns(runs: Run[]): { named: Run[]; earlier: Run[] } {
  const newest = [...runs].sort((a, b) => recordedAt(b) - recordedAt(a));
  return { named: newest.filter((r) => !r.name.includes("/")), earlier: newest.filter((r) => r.name.includes("/")) };
}

/** The papers a run holds results for, once each, in the order it lists them. */
export async function resultsPapers(reader: RunReader, topicId: string, runId: string): Promise<string[]> {
  return [...new Set((await reader.listResults({ topicId, runId })).map((r) => r.paperId))];
}

export type ResultsEntry = { paperId: string; title: string };

/** Each paper with results, titled by its publication; a paper the topic no longer lists keeps its id. */
export function resultsIndex(paperIds: string[], papers: { id: string; publication: { title: string } }[]): ResultsEntry[] {
  const titles = new Map(papers.map((p) => [p.id, p.publication.title]));
  return paperIds.map((paperId) => ({ paperId, title: titles.get(paperId) ?? paperId }));
}

const titleOrder = new Intl.Collator(undefined, { numeric: true });

/** The entries in the order the index's Title column shows them, which is `DataTable`'s: its numeric collator, so the two must agree; the run's own order when no sort is chosen. */
export function sortedEntries(entries: ResultsEntry[], sort: "ascending" | "descending" | undefined): ResultsEntry[] {
  if (!sort) return entries;
  const sign = sort === "descending" ? -1 : 1;
  return [...entries].sort((a, b) => sign * titleOrder.compare(a.title, b.title));
}

/** `null` for a paper the run did not read. */
export async function readPaperResult(
  reader: RunReader,
  topicId: string,
  runId: string,
  paperId: string,
): Promise<Result | null> {
  const [summary] = await reader.listResults({ topicId, runId, paperId });
  return summary ? reader.unsigned.getResult({ topicId, runId, resultId: summary.id }) : null;
}

export function runResultsData(run: Run, result: Result | null, sets: ReviewSet[], paperId: string): RunResultsData {
  const selectedItems = (setPaper: string) =>
    sets.filter((s) => s.paperId === setPaper).flatMap((s) => s.reviewItems.filter((i) => i.selected));
  return { run, result, paperItems: selectedItems(paperId), runWideItems: selectedItems(RUN_WIDE) };
}

export const runResultsUnavailable = (error: unknown) =>
  error instanceof ApiError && ["unimplemented", "unavailable"].includes(error.failure?.code ?? "");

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

export const cellText = (c: ResultCell) => c.values.map(valueText).join(", ");
export const cellSubject = (rowKey: string, field: string) => `cell:${rowKey}:${field}`;
export const itemSubject = (key: string) => `item:${key}`;

/** The run's text is the engine's rendering of the paper, not its PDF, so each place lands as approximate. */
export function runEvidence(
  data: RunResultsData,
  paper: { id: string; title: string },
): Evidence {
  const sha256 = data.run.papers.find((p) => p.paperId === paper.id)?.inputSha256 || paper.id;
  const places: Place[] = (data.result?.evidence ?? []).map((e) => ({
    id: e.key,
    source: sha256,
    resolution: "approximate",
    ...(e.kind === ResultEvidence_Kind.Quote
      ? {
          anchor: {
            "@context": "http://www.w3.org/ns/anno.jsonld",
            type: "Annotation",
            target: { source: { sha256 }, selector: [{ type: "TextQuoteSelector", exact: e.text }] },
          },
        }
      : { describes: [e.ref, e.at, e.text].filter(Boolean).join(", ") }),
  }));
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
      add(cellSubject(row.key, cell.field), cellText(cell), cell.field, cell.evidenceKeys);
  for (const item of [...data.paperItems, ...data.runWideItems]) add(itemSubject(item.key), item.summary, item.kind, item.evidenceKeys);
  return evidence;
}
