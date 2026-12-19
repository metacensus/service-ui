import {
  AnalysisFilter_Operator,
  Value_Kind,
  type AnalysisFilter,
  type AnalysisCounts,
  type AnalysisSelection,
  type Result,
  type ResultSummary,
  type Run,
  type Value,
  type Vocabulary,
} from "@metacensus/library-api";
import { countFieldsOf, defaultCounts } from "../spec/counts";

/** A field of the run's schema, as its frame names it. */
export type Field = {
  name: string;
  /** The engine's type: "integer" and "quantity" fields can hold counts. */
  type: string;
  /** The frame's entity that holds it. */
  entity: string;
  description: string;
  required: boolean;
  /** Filled by a rule from another field, not read from the paper. */
  derived: boolean;
  /** The `Vocabulary.name` whose entries are its values; empty for none. */
  vocabulary: string;
};

/** One row of one paper's result, reduced to the entry ids each field holds. */
export type Row = { paperId: string; entity: string; key: string; parentKey: string; cells: Record<string, string[]> };

/** What the run routes hold of a run at one schema version. */
export type RunData = {
  /** Each entity's parent, as the frame names it: empty for a top-level entity. */
  parents: Record<string, string>;
  fields: Field[];
  /** The fields that can hold a count: the integers and quantities. */
  countFields: string[];
  /** The counts a selection starts with. */
  defaultCounts: AnalysisCounts | undefined;
  rows: Row[];
  /** Each vocabulary's entries, in order: `Vocabulary.name` to `[id, label]`. */
  vocabularies: Record<string, [string, string][]>;
};

export type FieldValue = { id: string; label: string; rows: number; studies: number };

export type FieldStats = {
  /** The share of the entity's rows that hold a value for the field; undefined with no rows. */
  fill: number | undefined;
  values: FieldValue[];
};

export type Counts = { rows: number; ofRows: number; studies: number; ofStudies: number };

/** What the reads give a run's data: its vocabularies and results. */
export type RunReads = {
  listVocabularies: (req: { topicId: string; runId: string }) => Promise<Vocabulary[]>;
  getResult: (req: { topicId: string; runId: string; resultId: string }) => Promise<Result>;
  listResults: (req: { topicId: string; runId: string }) => Promise<ResultSummary[]>;
};

/** The most results read at once. */
export const READS_AT_ONCE = 6;

/** A value's id: the vocabulary entry a term names. A pending term, which names
 *  none, and a value of a field with no vocabulary have no id, since a filter's
 *  values are entry ids. */
const idOf = (value: Value): string | undefined => (value.kind === Value_Kind.Term ? value.term?.id || undefined : undefined);

export const dataOf = (run: Run, schemaVersion: string, vocabularies: Vocabulary[], results: Result[]): RunData => {
  const entities = run.frames.find((frame) => frame.version === schemaVersion)?.entities ?? [];
  return {
    parents: Object.fromEntries(entities.map((entity) => [entity.name, entity.parent])),
    fields: entities.flatMap((entity) =>
      entity.fields.map((field) => ({
        name: field.name,
        type: field.type,
        entity: entity.name,
        description: field.description,
        required: field.required,
        derived: field.mode === "computed" || field.computed !== undefined,
        vocabulary: field.vocabulary,
      })),
    ),
    countFields: countFieldsOf(entities),
    defaultCounts: defaultCounts(entities),
    rows: results
      .filter((result) => result.schemaVersion === schemaVersion)
      .flatMap((result) =>
        result.rows.map((row) => ({
          paperId: result.paperId,
          entity: row.entity,
          key: row.key,
          parentKey: row.parentKey,
          cells: Object.fromEntries(
            row.cells.map((cell) => [cell.field, cell.values.map(idOf).filter((id): id is string => id !== undefined)]),
          ),
        })),
      ),
    vocabularies: Object.fromEntries(
      vocabularies.map((v) => [v.name, v.entries.map((entry): [string, string] => [entry.id, entry.label])]),
    ),
  };
};

/** Runs `task` over each item, at most `limit` at once, keeping the items' order. */
export async function mapLimit<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    for (let i = next++; i < items.length; i = next++) out[i] = await task(items[i]!);
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/** Reads a run's vocabularies and the results of one schema version, a few at a time. */
export async function readRunResults(
  api: RunReads,
  topicId: string,
  runId: string,
  schemaVersion: string,
): Promise<{ vocabularies: Vocabulary[]; results: Result[] }> {
  const [vocabularies, summaries] = await Promise.all([
    api.listVocabularies({ topicId, runId }),
    api.listResults({ topicId, runId }),
  ]);
  const results = await mapLimit(
    summaries.filter((summary) => summary.schemaVersion === schemaVersion),
    READS_AT_ONCE,
    ({ id }) => api.getResult({ topicId, runId, resultId: id }),
  );
  return { vocabularies, results };
}

export const fieldOf = (data: RunData, name: string): Field | undefined => data.fields.find((field) => field.name === name);

export const labelOf = (data: RunData | undefined, field: Field | undefined, id: string): string =>
  data?.vocabularies[field?.vocabulary ?? ""]?.find(([entry]) => entry === id)?.[1] ?? id;

/** The entry ids a row holds for a field. A derived field holds none while the
 *  selection keeps only what the papers report. */
const idsOf = (data: RunData, row: Row, field: string, includeDerived: boolean): string[] =>
  !includeDerived && fieldOf(data, field)?.derived ? [] : (row.cells[field] ?? []);

/** A field's fill and its values with the rows and studies that hold each,
 *  counted from the run's results. A field lists all its vocabulary's entries,
 *  then any entry the results hold beyond them, most rows first. */
export function statsOf(data: RunData, field: Field, includeDerived = true): FieldStats {
  const rows = data.rows.filter((row) => row.entity === field.entity);
  const held = new Map<string, { rows: number; papers: Set<string> }>();
  let filled = 0;
  for (const row of rows) {
    const ids = new Set(idsOf(data, row, field.name, includeDerived));
    if (ids.size > 0) filled++;
    for (const id of ids) {
      const entry = held.get(id) ?? { rows: 0, papers: new Set<string>() };
      entry.rows++;
      entry.papers.add(row.paperId);
      held.set(id, entry);
    }
  }
  const listed = data.vocabularies[field.vocabulary] ?? [];
  const value = (id: string, label: string): FieldValue => ({
    id,
    label,
    rows: held.get(id)?.rows ?? 0,
    studies: held.get(id)?.papers.size ?? 0,
  });
  const known = new Set(listed.map(([id]) => id));
  const beyond = [...held.keys()].filter((id) => !known.has(id)).map((id) => value(id, id));
  beyond.sort((a, b) => b.rows - a.rows || a.label.localeCompare(b.label));
  return {
    fill: rows.length > 0 ? filled / rows.length : undefined,
    values: [...listed.map(([id, label]) => value(id, label)), ...beyond],
  };
}

/** The selection's clauses and filters, in the order the canvas shows them. */
export const filtersOf = (selection: AnalysisSelection | undefined): AnalysisFilter[] =>
  selection
    ? [selection.outcome, selection.exposure, selection.comparator, ...selection.filters].filter(
        (filter): filter is AnalysisFilter => filter !== undefined,
      )
    : [];

/** The values a selection reads: reported ones, or those and the ones a rule derived. */
export const VALUES = { reported: "Reported", derived: "Reported and derived" } as const;

const depth = (data: RunData, entity: string): number => (data.parents[entity] ? 1 + depth(data, data.parents[entity]!) : 0);

/** How a selection's two counts read for a reader: "events" or "total". */
export type CountRole = "events" | "total";

/** A count field a rule computes, which a selection keeping reported values cannot read. */
export type ComputedCount = { role: CountRole; field: string };

/** The selection's count fields that a rule computes, when it keeps reported values only. */
export const computedCounts = (data: RunData, counts: AnalysisCounts | undefined, includeDerived: boolean): ComputedCount[] =>
  includeDerived || !counts
    ? []
    : (["events", "total"] as const).flatMap((role) => (fieldOf(data, counts[role])?.derived ? [{ role, field: counts[role] }] : []));

/** What a member reads for a study, or every study, a computed count leaves out. */
export const computedReason = (computed: ComputedCount[]): string => {
  const named = computed.map(({ role, field }) => `the ${role} count (${field})`);
  return `${named.join(" and ")} ${named.length === 1 ? "is" : "are"} computed by a rule, and Values is set to "${VALUES.reported}".`;
};

/** What a member can change to read the studies a computed count leaves out. */
export const computedChange = `Under Your data, set Values to "${VALUES.derived}" or choose other Counts.`;

/** The rows and studies the filters keep, of the rows of the deepest entity
 *  that holds a filtered field (of all rows when nothing is filtered). A row
 *  passes a filter on its own entity by its own cells, and a filter on an
 *  ancestor entity through the row's parent chain. A filter on an entity that
 *  is neither is not applied: the counts are the results' view, and the
 *  contract's own count before a save is a gap. With `counts` and reported
 *  values only, a row whose entity, or an ancestor's, holds a count field a
 *  rule computes is not kept either, since the analysis refuses its count. */
function read(data: RunData, filters: AnalysisFilter[], includeDerived: boolean, counts: AnalysisCounts | undefined) {
  const placed = filters.flatMap((filter) => {
    const field = fieldOf(data, filter.field);
    return field ? [{ filter, entity: field.entity }] : [];
  });
  const target = placed.map((p) => p.entity).sort((a, b) => depth(data, b) - depth(data, a))[0];
  const rows = target === undefined ? data.rows : data.rows.filter((row) => row.entity === target);
  const byKey = new Map(data.rows.map((row) => [row.key, row]));
  const ancestorIn = (row: Row, entity: string): Row | undefined => {
    for (let at: Row | undefined = row; at; at = byKey.get(at.parentKey)) if (at.entity === entity) return at;
    return undefined;
  };
  const passed = rows.filter((row) =>
    placed.every(({ filter, entity }) => {
      const at = ancestorIn(row, entity);
      if (!at) return true;
      const hit = idsOf(data, at, filter.field, includeDerived).some((id) => filter.values.includes(id));
      return filter.operator === AnalysisFilter_Operator.NotIn ? !hit : hit;
    }),
  );
  const computed = computedCounts(data, counts, includeDerived);
  const refusedBy = (row: Row) => computed.filter(({ field }) => ancestorIn(row, fieldOf(data, field)!.entity));
  return { rows, passed, kept: passed.filter((row) => refusedBy(row).length === 0), refusedBy };
}

export function keeps(data: RunData, filters: AnalysisFilter[], includeDerived = true, counts?: AnalysisCounts): Counts {
  const { rows, kept } = read(data, filters, includeDerived, counts);
  return {
    rows: kept.length,
    ofRows: rows.length,
    studies: new Set(kept.map((row) => row.paperId)).size,
    ofStudies: new Set(rows.map((row) => row.paperId)).size,
  };
}

/** The studies the filters keep that a computed count leaves out, and the count fields that do it. */
export function leftOutByCounts(
  data: RunData,
  filters: AnalysisFilter[],
  includeDerived: boolean,
  counts: AnalysisCounts | undefined,
): { computed: ComputedCount[]; papers: string[] } {
  const { passed, kept, refusedBy } = read(data, filters, includeDerived, counts);
  const stays = new Set(kept.map((row) => row.paperId));
  const out = passed.filter((row) => refusedBy(row).length > 0);
  const fields = new Set(out.flatMap((row) => refusedBy(row).map(({ field }) => field)));
  return {
    computed: computedCounts(data, counts, includeDerived).filter(({ field }) => fields.has(field)),
    papers: [...new Set(out.map((row) => row.paperId))].filter((paperId) => !stays.has(paperId)),
  };
}

export const keepsText = ({ rows, ofRows, studies, ofStudies }: Counts) =>
  `Keeps ${rows} of ${ofRows} rows · ${studies} of ${ofStudies} studies`;

/** "1 study", "4 studies". */
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The share as "98% filled". */
export const filledText = (fill: number) => `${Math.round(fill * 100)}% filled`;

/** A field the picker greys: filled in under a fifth of its rows. */
export const isSparse = (fill: number | undefined) => fill !== undefined && fill < 0.2;

/** The field's values in a filter, as words: "is not" for a `NotIn`. */
export const filterText = (data: RunData | undefined, filter: AnalysisFilter | undefined): string => {
  if (!filter) return "Not set";
  const field = data && fieldOf(data, filter.field);
  const labels = filter.values.map((id) => labelOf(data, field, id)).join(", ");
  return filter.operator === AnalysisFilter_Operator.NotIn ? `not ${labels}` : labels;
};

export const toggled = (values: string[], id: string): string[] =>
  values.includes(id) ? values.filter((value) => value !== id) : [...values, id];

/** The fields the picker offers, in groups: the required ones first, then each
 *  entity's. A filter's values are vocabulary entry ids, so only fields with a
 *  vocabulary are offered, and none a clause or filter already uses. */
export function groupsOf(fields: Field[], taken: ReadonlySet<string>): { title: string; fields: Field[] }[] {
  const free = fields.filter((field) => field.vocabulary !== "" && !taken.has(field.name));
  const usual = free.filter((field) => field.required);
  const entities = [...new Set(free.map((field) => field.entity))];
  return [
    { title: "Usual fields", fields: usual },
    ...entities.map((entity) => ({
      title: entity,
      fields: free.filter((field) => field.entity === entity && !field.required),
    })),
  ].filter((group) => group.fields.length > 0);
}
