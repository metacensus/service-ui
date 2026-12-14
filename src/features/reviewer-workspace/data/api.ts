// The Data page's reads, from the API's run: each maps the API's records into
// the workspace's snapshot types, and gives a field the API does not carry the
// empty value the components already handle.

import {
  type Client,
  type PaperRecord,
  type ResultSummary,
  type Run,
  type UnsignedClient,
  type Vocabulary,
} from "@metacensus/library-api";
import { apiClient } from "@/lib/apiClient";
import type { LayerGroup, SchemaIndex } from "../model/schemaSelect";
import type { Manifest, PaperMeta, Row, RunLabels } from "../types";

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

/** A paper's run, its results and its papers' records, as the manifest is built from. */
export function manifestOf(run: Run, results: ResultSummary[], papers: PaperRecord[]): Manifest {
  const title = new Map(papers.map((p) => [p.id, p.publication?.title || p.id]));
  return {
    run_id: run.id,
    domain: "",
    snapshot_format_version: "",
    exported_at: run.recorded ?? "",
    blind: false,
    schema_version: results[0]?.schemaVersion ?? "",
    has_eval: false,
    papers: results.map(
      (r): PaperMeta => ({
        paper_id: r.paperId,
        document_id: r.paperId,
        title: title.get(r.paperId) ?? r.paperId,
        pdf: "",
        page_count: 0,
        row_count: r.rows,
        abstained_count: 0,
        field_fill_rate: 0,
        certainty_counts: {},
        tier_counts: {},
        pdf_available: false,
      })
    ),
    tier_totals: {},
    gate: { blocking_total: 0, by_tier: {} },
    rect_stats: {},
  };
}

/** The Data table's paper index: every paper of the manifest, without category counts. */
export const schemaIndexOf = (manifest: Manifest): SchemaIndex => ({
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

/** A paper's findings: none until the Data page maps a result's rows. */
export async function fetchPaperRows(_topicId: string, _runId: string, _paperId: string): Promise<Row[]> {
  return [];
}
