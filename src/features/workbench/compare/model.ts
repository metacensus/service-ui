import { AnalysisMeasure_Kind, type Analysis, type AnalysisSpec } from "@metacensus/library-api";
import { forestScale, type ForestEstimate, type ForestRow, type ForestScale } from "../result/ForestPlot";
import { MEASURES, findingsOf, resolve, valuesOf, type Values } from "../result/model";
import { modelIn } from "../shelf/history";

/** One result as a column of the comparison. */
export type Side = {
  analysis: Analysis;
  /** Its place on the shelf, from 1. */
  number: number;
  revision: AnalysisSpec | undefined;
  /** Who ran it, by name. */
  member: string;
};

/** A column's figures: its title line, its headline, the studies it pooled and its row of the table. */
export type Column = {
  side: Side;
  title: string;
  measure: string;
  /** The pooled estimate as written, unless the studies are not poolable. */
  headline?: { estimate: string; lower: string; upper: string };
  pooled?: ForestEstimate;
  /** The studies it pooled, by paper. */
  studies: ReadonlyMap<string, ForestRow>;
  cells: Record<Cell, string>;
};

export type Cell = "estimate" | "interval" | "iSquared" | "k" | "model";

export const CELLS: readonly { key: Cell; header: string }[] = [
  { key: "estimate", header: "Estimate" },
  { key: "interval", header: "95% CI" },
  { key: "iSquared", header: "I²" },
  { key: "k", header: "k" },
  { key: "model", header: "Model" },
];

const number = (values: Values, ref: string) => Number(values.get(ref));

export function columnOf(side: Side, name: (paperId: string) => string): Column {
  const { analysis } = side;
  const values = valuesOf(analysis);
  const { pooled, heterogeneity, notPoolable } = findingsOf(analysis.findings);
  const model = modelIn(side);
  const measure = MEASURES[pooled?.measure ?? side.revision?.selection?.measure ?? AnalysisMeasure_Kind.Unspecified];
  const k = pooled?.rows.length ?? 0;
  const estimate = pooled && !notPoolable ? { estimate: resolve(values, pooled.estimate), lower: resolve(values, pooled.ci95Lower), upper: resolve(values, pooled.ci95Upper) } : undefined;
  return {
    side,
    title: [`Result ${side.number}`, model, `k = ${k}`, `rev ${analysis.specRevision}`, side.member].filter(Boolean).join(" · "),
    measure: measure.name,
    headline: estimate,
    pooled: pooled && !notPoolable ? { label: "Pooled", estimate: number(values, pooled.estimate), lower: number(values, pooled.ci95Lower), upper: number(values, pooled.ci95Upper) } : undefined,
    studies: new Map(
      (notPoolable ? [] : (pooled?.rows ?? [])).map((row) => [
        row.paperId,
        {
          key: row.paperId,
          label: name(row.paperId),
          estimate: number(values, row.estimate),
          lower: number(values, row.ci95Lower),
          upper: number(values, row.ci95Upper),
          weight: row.weight ? number(values, row.weight) : undefined,
        },
      ]),
    ),
    cells: {
      estimate: estimate?.estimate ?? "Not poolable",
      interval: estimate ? `${estimate.lower} to ${estimate.upper}` : "—",
      iSquared: heterogeneity && !notPoolable ? `${resolve(values, heterogeneity.iSquared)}%` : "—",
      k: String(k),
      model: model ?? "—",
    },
  };
}

/** What the columns' plots share: one row order, every study any column pooled in the order first met, and one scale over every interval. */
export function shared(columns: readonly Column[]): { order: string[]; scale: ForestScale } {
  const order = [...new Set(columns.flatMap((c) => [...c.studies.keys()]))];
  const measured = columns.find((c) => c.pooled)?.side.analysis;
  const kind = measured ? MEASURES[findingsOf(measured.findings).pooled!.measure] : MEASURES[AnalysisMeasure_Kind.OddsRatio];
  const rows = columns.flatMap((c) => [...c.studies.values(), ...(c.pooled ? [{ key: "pooled", ...c.pooled }] : [])]);
  return { order, scale: forestScale(rows, undefined, kind.log ? "log" : "linear", kind.none) };
}

/** A column's plot rows in the shared order, a study it did not pool left out. */
export const rowsIn = (column: Column, order: readonly string[], name: (paperId: string) => string): ForestRow[] =>
  order.map((key) => column.studies.get(key) ?? { key, label: name(key), leftOut: true });

/** Whether a cell differs from the first column's. */
export const changed = (columns: readonly Column[], column: Column, cell: Cell) => column.cells[cell] !== columns[0]?.cells[cell];
