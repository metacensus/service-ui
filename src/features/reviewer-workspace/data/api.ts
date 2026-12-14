// The Data page's reads, from the API's run: each maps the API's records into
// the workspace's snapshot types, and gives a field the API does not carry the
// empty value the components already handle.

import {
  Value_Kind,
  type Client,
  type PaperRecord,
  type Result,
  type ResultEvidence,
  type ResultRow,
  type ResultSummary,
  type Run,
  type UnsignedClient,
  type Value,
  type Vocabulary,
} from "@metacensus/library-api";
import { apiClient } from "@/lib/apiClient";
import type { LayerGroup, SchemaIndex } from "../model/schemaSelect";
import type { Manifest, PaperMeta, ProvenanceEntry, ProvSource, Row, RunLabels } from "../types";

export type ReviewReader = Pick<Client, "listResults" | "listPapers"> & {
  unsigned: Pick<UnsignedClient, "listRuns" | "listVocabularies">;
};

/** The fields the Data table's schema layers select on. */
const LAYERS: SchemaIndex["layers"] = {
  Variants: { category_field: "entity_locus_type", item_field: "entity_id" },
  "Study context": { category_field: "study_design_id", item_field: null },
  Outcomes: { category_field: "outcome_category", item_field: "outcome_id" },
  Results: { category_field: "effect_size_type", item_field: null },
};

const NO_COUNTS = (): Record<LayerGroup, Record<string, never>> => ({
  Variants: {},
  "Study context": {},
  Outcomes: {},
  Results: {},
});

export function manifestOf(run: Run, results: ResultSummary[], papers: PaperRecord[]): Manifest {
  const title = new Map(papers.map((p) => [p.id, p.publication?.title || p.id]));
  const publication = new Map(papers.map((p) => [p.id, p.publicationId]));
  const file = new Map(run.papers.map((p) => [p.paperId, p.publicationFileId]));
  const inputSha256 = new Map(run.papers.map((p) => [p.paperId, p.inputSha256]));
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
        input_sha256: inputSha256.get(r.paperId) || undefined,
      };
    }),
    tier_totals: {},
    gate: { blocking_total: 0, by_tier: {} },
    rect_stats: {},
  };
}

/** The Data table's paper index: every paper of the manifest, without category counts. */
const schemaIndexOf = (manifest: Manifest): SchemaIndex => ({
  run_id: manifest.run_id,
  layers: LAYERS,
  papers: manifest.papers.map((p) => ({
    paper_id: p.paper_id,
    title: p.title,
    row_count: p.row_count,
    categories: NO_COUNTS(),
    items: NO_COUNTS(),
  })),
});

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

async function readManifest(reader: ReviewReader, topicId: string, run: Run): Promise<Manifest> {
  const [results, papers] = await Promise.all([
    reader.listResults({ topicId, runId: run.id }),
    reader.listPapers({ topicId }),
  ]);
  return manifestOf(run, results, papers);
}

async function readRun(reader: ReviewReader, topicId: string, runId: string): Promise<Run> {
  const run = (await reader.unsigned.listRuns({ topicId })).find((r) => r.id === runId);
  if (!run) throw new Error(`No run ${runId} in topic ${topicId}`);
  return run;
}

export async function fetchManifest(topicId: string, runId: string, reader: ReviewReader = apiClient): Promise<Manifest> {
  return readManifest(reader, topicId, await readRun(reader, topicId, runId));
}

export async function fetchSchemaIndex(topicId: string, runId: string, reader: ReviewReader = apiClient): Promise<SchemaIndex> {
  return schemaIndexOf(await fetchManifest(topicId, runId, reader));
}

export async function fetchRunLabels(topicId: string, runId: string, reader: ReviewReader = apiClient): Promise<RunLabels> {
  const [run, vocabularies] = await Promise.all([
    readRun(reader, topicId, runId),
    reader.unsigned.listVocabularies({ topicId, runId }),
  ]);
  return labelsOf(run, vocabularies);
}
