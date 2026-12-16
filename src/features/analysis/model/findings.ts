import type { Evidence, ForestRow, Place } from "@metacensus/library-ui";
import type { PdfSource } from "@metacensus/library-ui/pdf";
import { cellText } from "@/features/extraction";
import {
  Provenance_Act,
  ResultEvidence_Kind,
  Value_Kind,
  type Judgment,
  type Result,
  type ReviewItem,
  type ReviewSet,
  type Run,
  type RunFrame_Entity,
  type Value,
} from "@metacensus/library-api";

const recordedAt = (r: { recorded?: string }) => Date.parse(r.recorded ?? "") || 0;

const newestFirst = <T extends { recorded?: string }>(records: readonly T[]) =>
  [...records].sort((a, b) => recordedAt(b) - recordedAt(a));

/** The run-wide review set is a run's last write, so a run holding it is finished. */
export const isFinished = (sets: readonly ReviewSet[]) => sets.some((s) => s.paperId === "");

export type FinishedRun = { run: Run; sets: ReviewSet[] };

/** The latest recorded run that is finished, with its review sets, reading each run's sets newest first until one is; `null` when none is. */
export async function latestFinished(
  runs: readonly Run[],
  readSets: (runId: string) => Promise<ReviewSet[]>,
): Promise<FinishedRun | null> {
  for (const run of newestFirst(runs)) {
    const sets = await readSets(run.id);
    if (isFinished(sets)) return { run, sets };
  }
  return null;
}

/** The entities of the run's latest frame: a run amends its schema forward, so the latest resolves every result's fields. */
export const frameEntities = (run: Run): RunFrame_Entity[] => run.frames.at(-1)?.entities ?? [];

const NUMERIC = new Set(["number", "integer", "quantity"]);

/** The fields of `entity` that can hold an estimate or a bound. */
export const numericFields = (entities: readonly RunFrame_Entity[], entity: string) =>
  (entities.find((e) => e.name === entity)?.fields ?? []).filter((f) => NUMERIC.has(f.type)).map((f) => f.name);

export type EffectFields = { entity: string; estimate: string; lower: string; upper: string };

export const isComplete = (fields: EffectFields) => Object.values(fields).every(Boolean);

const cellKey = (rowKey: string, field: string) => JSON.stringify([rowKey, field]);

/** Who settled the run's items: the latest judgment on each, the run's judgments read oldest first. */
export type Agreement = {
  covering: Map<string, ReviewItem[]>;
  latest: Map<string, Judgment>;
};

export function agreement(sets: readonly ReviewSet[], judgments: readonly Judgment[]): Agreement {
  const covering = new Map<string, ReviewItem[]>();
  for (const item of sets.flatMap((s) => s.reviewItems))
    for (const { rowKey, field } of item.covers) {
      const key = cellKey(rowKey, field);
      covering.set(key, [...(covering.get(key) ?? []), item]);
    }
  const latest = new Map<string, Judgment>();
  for (const j of judgments) {
    const held = latest.get(j.itemKey);
    if (!held || recordedAt(j) >= recordedAt(held)) latest.set(j.itemKey, j);
  }
  return { covering, latest };
}

/** Why a cell's value is not drawn: a value it lacks, one a member rejected, or one it holds unsettled. */
export type Withheld = "missing" | "rejected" | "unsettled";

/** The cell's values as its judgments leave them: a `conflict` item no one has judged withholds them, a rejection withdraws them, a correction replaces them. */
export function settled(
  { covering, latest }: Agreement,
  rowKey: string,
  field: string,
  values: readonly Value[],
): Value[] | Withheld {
  let kept: readonly Value[] = values;
  for (const item of covering.get(cellKey(rowKey, field)) ?? []) {
    const judgment = latest.get(item.key);
    switch (judgment?.acts[0]?.act) {
      case Provenance_Act.Rejected:
        return "rejected";
      case Provenance_Act.Corrected:
        kept = judgment.corrected;
        break;
      case undefined:
        if (item.kind === "conflict") return "unsettled";
    }
  }
  return [...kept];
}

const finite = (text: string | undefined) => {
  const n = text ? Number(text) : NaN;
  return Number.isFinite(n) ? n : undefined;
};

/** A value as a number; a bound also reads a printed range's own end, so one interval field can serve as both. */
export function numberOf(value: Value | undefined, bound?: "lower" | "upper"): number | undefined {
  if (value?.kind === Value_Kind.Number) return finite(value.number);
  if (value?.kind !== Value_Kind.Quantity) return undefined;
  const q = value.quantity;
  return finite(q?.value) ?? (bound ? finite(q?.[bound]?.value) : undefined);
}

/** A paper the run read: its result, or why there is none to read — the run failed on the paper, or its result could not be read. */
export type PaperResult = { paperId: string; title: string; result: Result | undefined; unread?: "failed" | "unreadable" };

/** The subject a cell's SourceRef names. */
export const cellSubject = cellKey;

/** A paper's cells and the passages they cite, in the paper's PDF where one opens. The run quotes its own rendering of the paper, so each place lands as approximate. */
export function paperEvidence({ paperId, title, result }: PaperResult, pdf?: PdfSource): Evidence {
  const source = pdf?.sha256 || paperId;
  const places: Place[] = (result?.evidence ?? []).map((e) => ({
    id: e.key,
    source,
    resolution: "approximate",
    ...(e.kind === ResultEvidence_Kind.Quote
      ? {
          anchor: {
            "@context": "http://www.w3.org/ns/anno.jsonld",
            type: "Annotation",
            target: { source: { sha256: source }, selector: [{ type: "TextQuoteSelector", exact: e.text }] },
          },
        }
      : { describes: [e.ref, e.at, e.text].filter(Boolean).join(", ") }),
  }));
  const known = new Set(places.map((p) => p.id));
  const cells = (result?.rows ?? []).flatMap((row) => row.cells.map((cell) => ({ id: cellSubject(row.key, cell.field), cell })));
  return {
    sources: [{ sha256: source, title, cite: title, pdf }],
    places,
    subjects: cells.map(({ id, cell }) => ({ id, text: cellText(cell), label: cell.field })),
    links: cells.flatMap(({ id, cell }) => cell.evidenceKeys.filter((k) => known.has(k)).map((place) => ({ subject: id, place }))),
  };
}

export type LeftOut = { key: string; label: string; reason: "failed" | "unreadable" | "no-row" | Withheld; field?: string };

export type Effects = { rows: ForestRow[]; leftOut: LeftOut[] };

/** Each paper's rows of the entity as effects, drawn only where every picked cell holds a settled number; every paper or row left out, with why. Several rows of one paper are told apart by the entity's `key` fields, else by their order. */
export function effects(
  papers: readonly PaperResult[],
  fields: EffectFields,
  agreed: Agreement,
  keyFields: readonly string[] = [],
): Effects {
  const out: Effects = { rows: [], leftOut: [] };
  for (const { paperId, title, result, unread } of papers) {
    const rows = (result?.rows ?? []).filter((r) => r.entity === fields.entity);
    if (rows.length === 0) out.leftOut.push({ key: paperId, label: title, reason: unread ?? "no-row" });
    rows.forEach((row, i) => {
      const keyed = keyFields.flatMap((k) => row.cells.filter((c) => c.field === k).map(cellText)).filter(Boolean);
      const label = rows.length > 1 ? `${title}, ${keyed.length > 0 ? keyed.join(", ") : `row ${i + 1}`}` : title;
      const read = (field: string, bound?: "lower" | "upper") => {
        const values = settled(agreed, row.key, field, row.cells.find((c) => c.field === field)?.values ?? []);
        if (typeof values === "string") return values;
        return numberOf(values[0], bound) ?? "missing";
      };
      const picked = [
        [fields.estimate, read(fields.estimate)],
        [fields.lower, read(fields.lower, "lower")],
        [fields.upper, read(fields.upper, "upper")],
      ] as const;
      const withheld =
        picked.find(([, v]) => v === "unsettled") ??
        picked.find(([, v]) => v === "rejected") ??
        picked.find(([, v]) => typeof v === "string");
      if (withheld) {
        out.leftOut.push({ key: row.key, label, reason: withheld[1] as Withheld, field: withheld[0] });
        return;
      }
      const [estimate, low, high] = picked.map(([, v]) => v as number);
      out.rows.push({ key: row.key, label, estimate, low, high });
    });
  }
  return out;
}
