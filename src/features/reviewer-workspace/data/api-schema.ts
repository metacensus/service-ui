import { useMemo } from "react";
import {
  queryOptions,
  useQueries,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import {
  Value_Kind,
  type Result,
  type Run,
  type Value,
  type Vocabulary,
} from "@metacensus/library-api";

import { apiClient } from "@/lib/apiClient";
import type {
  NumericStats,
  SchemaField,
  SchemaSummary,
  TopValue,
} from "@/features/reviewer-workspace/types";

/** How many of a field's most frequent values the summary keeps. */
export const TOP_N = 10;

/** How many results are read at once: each is large and slow to serve. */
export const RESULT_READS = 6;

/** The topic's runs, under the key and read the selected run is taken from, so the page reads them once. */
const runsQuery = (topicId: string) =>
  queryOptions({
    queryKey: ["runs", topicId],
    queryFn: () => apiClient.unsigned.listRuns({ topicId }),
  });

const vocabulariesQuery = (topicId: string, runId: string) =>
  queryOptions({
    queryKey: ["run-vocabularies", topicId, runId],
    queryFn: () => apiClient.unsigned.listVocabularies({ topicId, runId }),
  });

/** The run's results, under the keys and reads the other pages hold them by, so they share the cache. */
const summariesQuery = (topicId: string, runId: string) =>
  queryOptions({
    queryKey: ["run-results", topicId, runId],
    queryFn: () => apiClient.listResults({ topicId, runId }),
  });

/** A stored result never changes. */
export const resultQuery = (topicId: string, runId: string, resultId: string) =>
  queryOptions({
    queryKey: ["run-result", topicId, runId, resultId],
    queryFn: () => apiClient.unsigned.getResult({ topicId, runId, resultId }),
    staleTime: Infinity,
  });

export type ApiSchemaSummary = {
  /** Set once the run is read: its fields at once, their counts over the results read so far. */
  summary: SchemaSummary | undefined;
  /** How many of the run's results are read. */
  read: number;
  /** How many results the run holds; undefined until they are listed. */
  total: number | undefined;
  isLoading: boolean;
  isError: boolean;
};

/**
 * The run's schema summary, read from the API: the latest frame's fields as
 * soon as the run is read, and their fill and values counted over each result
 * as it arrives, at most `RESULT_READS` read at once.
 */
export function useApiSchemaSummary(topicId: string, runId: string | null): ApiSchemaSummary {
  const queryClient = useQueryClient();
  const enabled = runId !== null;
  const id = runId ?? "";
  const runs = useQuery({ ...runsQuery(topicId), enabled });
  const vocabularies = useQuery({ ...vocabulariesQuery(topicId, id), enabled });
  const summaries = useQuery({ ...summariesQuery(topicId, id), enabled });
  const run = runs.data?.find((r) => r.id === runId);

  const reads = (summaries.data ?? []).map((summary) => resultQuery(topicId, id, summary.id));
  const open = openReads(
    reads.map((options) => {
      const status = queryClient.getQueryState(options.queryKey)?.status;
      return status === "success" || status === "error";
    })
  );
  const loaded = useQueries({
    queries: reads.map((options, i) => ({ ...options, enabled: open[i] })),
    combine: readResults,
  });

  const summary = useMemo(
    () => run && schemaSummaryOf(run, loaded, vocabularies.data ?? []),
    [run, loaded, vocabularies.data]
  );
  return {
    summary,
    read: loaded.length,
    total: summaries.data?.length,
    isLoading: runs.isLoading,
    isError: runs.isError || (runs.isSuccess && run === undefined),
  };
}

/** The results read so far; stable, so the query keeps its combined value between renders. */
const readResults = (queries: UseQueryResult<Result>[]): Result[] =>
  queries.flatMap((query) => (query.data ? [query.data] : []));

/** Which reads may run: every settled one, and the first `RESULT_READS` of the rest. */
export function openReads(settled: boolean[]): boolean[] {
  let unsettled = 0;
  return settled.map((done) => done || unsettled++ < RESULT_READS);
}

const cellKey = (entity: string, field: string) => JSON.stringify([entity, field]);

/** A field's name in the summary: bare, or qualified by its entity where two entities share it. */
function fieldNames(entities: Run["frames"][number]["entities"]): Map<string, string> {
  const uses = new Map<string, number>();
  for (const entity of entities)
    for (const field of entity.fields) uses.set(field.name, (uses.get(field.name) ?? 0) + 1);
  return new Map(
    entities.flatMap((entity) =>
      entity.fields.map(
        (field) =>
          [
            cellKey(entity.name, field.name),
            uses.get(field.name)! > 1 ? `${entity.name}.${field.name}` : field.name,
          ] as const
      )
    )
  );
}

type Tally = {
  rows: number;
  filled: number;
  papers: Set<string>;
  counts: Map<string, number>;
  numbers: number[];
};

/** The run's latest frame as a schema summary, its counts over `results`. */
export function schemaSummaryOf(
  run: Run,
  results: Result[],
  vocabularies: Vocabulary[]
): SchemaSummary {
  const frame = run.frames.at(-1);
  const entities = frame?.entities ?? [];
  const names = fieldNames(entities);
  const labels = termLabels(vocabularies);
  const tallies = new Map<string, Tally>(
    [...names.keys()].map((key) => [
      key,
      { rows: 0, filled: 0, papers: new Set(), counts: new Map(), numbers: [] },
    ])
  );
  const fieldsOf = new Map(entities.map((entity) => [entity.name, entity.fields]));

  for (const result of results) {
    for (const row of result.rows) {
      const cells = new Map(row.cells.map((cell) => [cell.field, cell.values]));
      for (const field of fieldsOf.get(row.entity) ?? []) {
        const tally = tallies.get(cellKey(row.entity, field.name))!;
        tally.rows += 1;
        const present = (cells.get(field.name) ?? []).filter(
          (value) => value.kind !== Value_Kind.Missing
        );
        if (present.length === 0) continue;
        tally.filled += 1;
        tally.papers.add(result.paperId);
        for (const value of present) {
          const shown = display(value, labels);
          tally.counts.set(shown, (tally.counts.get(shown) ?? 0) + 1);
          const number = numberOf(value);
          if (number !== undefined) tally.numbers.push(number);
        }
      }
    }
  }

  const fields: SchemaField[] = entities.flatMap((entity) =>
    entity.fields.map((field) => {
      const key = cellKey(entity.name, field.name);
      const tally = tallies.get(key)!;
      return {
        name: names.get(key)!,
        type: field.type || null,
        required: field.required,
        identity_dimension: entity.key.includes(field.name),
        description: field.description || null,
        non_null_count: tally.filled,
        total_count: tally.rows,
        fill_rate: tally.rows === 0 ? 0 : tally.filled / tally.rows,
        papers_populating: tally.papers.size,
        distinct_values: tally.counts.size,
        numeric: numericOf(tally.numbers),
        top_values: topValues(tally.counts),
      };
    })
  );

  return {
    schema_version: frame?.version ?? "",
    field_count: fields.length,
    top_n: TOP_N,
    fields,
  };
}

const termLabels = (vocabularies: Vocabulary[]): Map<string, string> =>
  new Map(
    vocabularies.flatMap((vocabulary) =>
      vocabulary.entries.map((entry) => [cellKey(vocabulary.name, entry.id), entry.label] as const)
    )
  );

/** A value as a reviewer reads it: a term by its entry's label. */
function display(value: Value, labels: Map<string, string>): string {
  switch (value.kind) {
    case Value_Kind.Number:
      return value.number;
    case Value_Kind.Flag:
      return String(value.flag);
    case Value_Kind.Term: {
      const term = value.term;
      if (!term) return "";
      return labels.get(cellKey(term.vocabulary, term.id)) || term.printed || term.id;
    }
    case Value_Kind.Quantity:
      return value.quantity?.asPrinted ?? "";
    default:
      return value.text;
  }
}

function numberOf(value: Value): number | undefined {
  const decimal =
    value.kind === Value_Kind.Number
      ? value.number
      : value.kind === Value_Kind.Quantity
        ? value.quantity?.value
        : undefined;
  if (!decimal) return undefined;
  const number = Number(decimal);
  return Number.isFinite(number) ? number : undefined;
}

const numericOf = (numbers: number[]): NumericStats | undefined =>
  numbers.length === 0
    ? undefined
    : {
        min: numbers.reduce((a, b) => Math.min(a, b)),
        max: numbers.reduce((a, b) => Math.max(a, b)),
        count_non_null: numbers.length,
      };

const topValues = (counts: Map<string, number>): TopValue[] =>
  [...counts]
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .slice(0, TOP_N)
    .map(([value, count]) => ({ value, count }));
