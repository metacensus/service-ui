// The Data page's reads, from the API's run: each maps the API's records into
// the workspace's snapshot types, and gives a field the API does not carry the
// empty value the components already handle.

import type { QueryClient } from "@tanstack/react-query";
import {
  Value_Kind,
  type Client,
  type PaperRecord,
  type Result,
  type ResultEvidence,
  type ResultRow,
  type ResultSummary,
  type Run,
  type Value,
  type Vocabulary,
} from "@metacensus/library-api";
import { apiClient } from "@/lib/apiClient";
import { resultQuery, resultsQuery, runsQuery } from "@/features/extraction";
import { rowMatcher, type Catalog, type PaperIndex, type SchemaIndex } from "../model/schemaSelect";
import type { Manifest, PaperMeta, ProvenanceEntry, ProvSource, Row, RunLabels } from "../types";
import { RESULT_READS, vocabulariesQuery } from "./api-schema";

export type ReviewReader = Pick<Client, "listPapers">;

export function manifestOf(run: Run, results: ResultSummary[], papers: PaperRecord[]): Manifest {
  const title = new Map(papers.map((p) => [p.id, p.publication?.title || p.id]));
  const publication = new Map(papers.map((p) => [p.id, p.publicationId]));
  const file = new Map(run.papers.map((p) => [p.paperId, p.publicationFileId]));
  return {
    run_id: run.id,
    domain: "",
    snapshot_format_version: "",
    exported_at: run.recorded ?? "",
    blind: false,
    schema_version: results[0]?.schemaVersion ?? "",
    has_eval: false,
    papers: results.map((r): PaperMeta => {
      const publicationId = publication.get(r.paperId);
      const publicationFileId = file.get(r.paperId);
      const pdf =
        publicationId && publicationFileId
          ? apiClient.getPublicationFile({ publicationId, publicationFileId })
          : "";
      return {
        paper_id: r.paperId,
        document_id: r.paperId,
        title: title.get(r.paperId) ?? r.paperId,
        pdf,
        page_count: 0,
        row_count: r.rows,
        abstained_count: 0,
        field_fill_rate: 0,
        certainty_counts: {},
        tier_counts: {},
        pdf_available: pdf !== "",
        publication_id: publication.get(r.paperId) || undefined,
      };
    }),
    tier_totals: {},
    gate: { blocking_total: 0, by_tier: {} },
    rect_stats: {},
  };
}

/** The findings of a result that fall in each category of the catalog: group → category key → findings. */
export function categoryCountsOf(catalog: Catalog, result: Result): PaperIndex["categories"] {
  const rows = rowsOf(result);
  return Object.fromEntries(
    catalog.map(({ name, categories }) => [
      name,
      Object.fromEntries(
        categories.map((category) => {
          const term = { key: `${name}|${category.key}`, group: name, category, label: category.label };
          return [category.key, rows.filter(rowMatcher([term], "any", result.paperId)).length];
        })
      ),
    ])
  );
}

/** Runs `read` over `items`, at most `RESULT_READS` at once. */
async function readBounded<T, R>(items: T[], read: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await read(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(RESULT_READS, items.length) }, worker));
  return out;
}

/** The Data table's paper index: every paper of the manifest, with its findings in each category of the catalog. */
const schemaIndexOf = (manifest: Manifest, categories: Map<string, PaperIndex["categories"]>): SchemaIndex => ({
  run_id: manifest.run_id,
  papers: manifest.papers.map((p) => ({
    paper_id: p.paper_id,
    title: p.title,
    row_count: p.row_count,
    categories: categories.get(p.paper_id) ?? {},
  })),
});

/** The labels of a run whose vocabularies are not read: every value shows as stored. */
export const NO_LABELS: RunLabels = { field_labels: {}, id_labels: {}, measure_labels: {}, frame_tags: {} };

/** Each vocabulary's entry labels, under every field of the run's frames that holds it. */
export function labelsOf(run: Run, vocabularies: Vocabulary[]): RunLabels {
  const entries = new Map(
    vocabularies.map((v) => [v.name, Object.fromEntries(v.entries.map((e) => [e.id, e.label]))])
  );
  const id_labels: RunLabels["id_labels"] = {};
  for (const frame of run.frames)
    for (const entity of frame.entities)
      for (const field of entity.fields) {
        const labels = entries.get(field.vocabulary);
        if (labels) id_labels[field.name] = labels;
      }
  return { field_labels: {}, id_labels, measure_labels: {}, frame_tags: {} };
}

function valueOf(v: Value): unknown {
  switch (v.kind) {
    case Value_Kind.Text:
      return v.text;
    case Value_Kind.Number: {
      const n = Number(v.number);
      return v.number && Number.isFinite(n) ? n : null;
    }
    case Value_Kind.Flag:
      return v.flag;
    case Value_Kind.Term:
      return v.term?.id || v.term?.printed || null;
    case Value_Kind.Quantity: {
      const n = Number(v.quantity?.value);
      return v.quantity?.value && Number.isFinite(n) ? n : (v.quantity?.asPrinted ?? null);
    }
    default:
      return null;
  }
}

const sourceOf = (e: ResultEvidence): ProvSource => ({
  quote: e.text,
  location: [e.ref, e.at].filter(Boolean).join(", "),
  page: 0,
});

type Provenance = ProvenanceEntry & { missing_reason?: string };

/**
 * One row per finding: a row without children, its ancestors' cells beneath
 * its own. A cell with evidence is the paper's; one without is derived.
 */
export function rowsOf(result: Result): Row[] {
  const byKey = new Map(result.rows.map((r) => [r.key, r]));
  const parents = new Set(result.rows.map((r) => r.parentKey).filter(Boolean));
  const evidence = new Map(result.evidence.map((e) => [e.key, e]));
  const lineage = (key: string) => {
    const chain: ResultRow[] = [];
    // Stops at a row already seen, so a malformed cycle ends.
    for (let row = byKey.get(key); row && !chain.includes(row); row = byKey.get(row.parentKey)) chain.unshift(row);
    return chain;
  };
  return result.rows
    .filter((r) => !parents.has(r.key))
    .map((leaf, row_index) => {
      const fields: Row["fields"] = {};
      const provenance: Record<string, Provenance> = {};
      for (const row of lineage(leaf.key))
        for (const cell of row.cells) {
          const values = cell.values.map(valueOf);
          fields[cell.field] = values.length === 1 ? values[0] : values;
          const sources = cell.evidenceKeys.flatMap((k) => {
            const e = evidence.get(k);
            return e ? [sourceOf(e)] : [];
          });
          const missing = cell.values.find((v) => v.kind === Value_Kind.Missing)?.missing;
          provenance[cell.field] = {
            type: cell.evidenceKeys.length > 0 ? "paper" : "derived",
            sources,
            ...(missing && { missing_reason: missing.replaceAll("_", " ") }),
          };
        }
      return { row_index, identity: { document_id: result.paperId }, fields, provenance };
    });
}

async function readManifest(queryClient: QueryClient, reader: ReviewReader, topicId: string, run: Run): Promise<Manifest> {
  const [results, papers] = await Promise.all([
    queryClient.ensureQueryData(resultsQuery(topicId, run.id)),
    reader.listPapers({ topicId }),
  ]);
  return manifestOf(run, results, papers);
}

async function readRun(queryClient: QueryClient, topicId: string, runId: string): Promise<Run> {
  const run = (await queryClient.ensureQueryData(runsQuery(topicId))).find((r) => r.id === runId);
  if (!run) throw new Error(`No run ${runId} in topic ${topicId}`);
  return run;
}

export async function fetchManifest(
  queryClient: QueryClient,
  topicId: string,
  runId: string,
  reader: ReviewReader = apiClient
): Promise<Manifest> {
  return readManifest(queryClient, reader, topicId, await readRun(queryClient, topicId, runId));
}

/**
 * The paper index, each paper's categories counted over its result, which is
 * read through the run's shared queries, at most `RESULT_READS` at once.
 */
export async function fetchSchemaIndex(
  queryClient: QueryClient,
  topicId: string,
  runId: string,
  catalog: Catalog,
  reader: ReviewReader = apiClient
): Promise<SchemaIndex> {
  const manifest = await fetchManifest(queryClient, topicId, runId, reader);
  const summaries = await queryClient.ensureQueryData(resultsQuery(topicId, runId));
  const results = await readBounded(summaries, (summary) =>
    queryClient.ensureQueryData(resultQuery(topicId, runId, summary.id))
  );
  return schemaIndexOf(manifest, new Map(results.map((result) => [result.paperId, categoryCountsOf(catalog, result)])));
}

export async function fetchRunLabels(queryClient: QueryClient, topicId: string, runId: string): Promise<RunLabels> {
  const [run, vocabularies] = await Promise.all([
    readRun(queryClient, topicId, runId),
    queryClient.ensureQueryData(vocabulariesQuery(topicId, runId)),
  ]);
  return labelsOf(run, vocabularies);
}
