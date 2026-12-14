import {
  AnalysisCaution_Kind,
  AnalysisFinding_Kind,
  AnalysisMeasure_Kind,
  AnalysisNotPoolable_Reason,
  AnalysisTable_Column_Role,
  Analysis_Status,
  type Analysis,
  type AnalysisFinding,
  type AnalysisHeterogeneity,
  type AnalysisNotPoolable,
  type AnalysisPooledEstimate,
  type AnalysisStep,
  type AnalysisTable,
} from "@metacensus/library-api";

/** Each recorded value of the analysis by its reference. */
export type Values = ReadonlyMap<string, string>;

export const valuesOf = (analysis: Analysis): Values => new Map((analysis.receipt?.values ?? []).map((v) => [v.ref, v.value]));

/** A number as the app writes it: to two places, or two significant figures under 0.01. */
export const formatNumber = (n: number) => (n === 0 ? "0" : Math.abs(n) < 0.01 ? n.toPrecision(2) : n.toFixed(2));

/** A recorded value as the app writes it: as `formatNumber`, and a whole number as printed. */
export function formatValue(printed: string): string {
  const n = Number(printed);
  if (printed === "" || !Number.isFinite(n) || !printed.includes(".")) return printed;
  return formatNumber(n);
}

/** The value a reference names, formatted; a dash for one the receipt lacks. */
export const resolve = (values: Values, ref: string) => {
  const printed = values.get(ref);
  return printed === undefined ? "—" : formatValue(printed);
};

/** The narrative's text with each `{ref}` resolved through the receipt. */
export const reading = (text: string, values: Values) => text.replace(/\{([^{}]+)\}/g, (_, ref: string) => resolve(values, ref));

export const MEASURES: Record<AnalysisMeasure_Kind, { name: string; short: string; log: boolean; none: number }> = {
  [AnalysisMeasure_Kind.Unspecified]: { name: "Estimate", short: "Est.", log: false, none: 0 },
  [AnalysisMeasure_Kind.OddsRatio]: { name: "Odds ratio", short: "OR", log: true, none: 1 },
  [AnalysisMeasure_Kind.RiskRatio]: { name: "Risk ratio", short: "RR", log: true, none: 1 },
};

/** The caution the app adds when the last fit's plan was set after a result was seen. */
export const AFTER_RESULT_SEEN = "This plan was set after a result was seen.";

export const CAUTIONS: Record<AnalysisCaution_Kind, string> = {
  [AnalysisCaution_Kind.Unspecified]: "A caution the app cannot name.",
  [AnalysisCaution_Kind.FewerThanFiveStudies]: "Fewer than five studies were pooled.",
  [AnalysisCaution_Kind.HeterogeneityUnreliable]: "Too few studies to measure how much they disagree.",
  [AnalysisCaution_Kind.ZeroCellsRepaired]: "A study's group had no events, and the step repaired it.",
};

export const NOT_POOLABLE: Record<AnalysisNotPoolable_Reason, string> = {
  [AnalysisNotPoolable_Reason.Unspecified]: "The studies cannot be pooled.",
  [AnalysisNotPoolable_Reason.FewerThanTwoStudies]: "Fewer than two studies remain.",
  [AnalysisNotPoolable_Reason.MixedAdjustment]: "Adjusted and unadjusted ratios are mixed.",
  [AnalysisNotPoolable_Reason.OverlapUnresolved]: "Both papers of an overlap remain.",
  [AnalysisNotPoolable_Reason.UnmappedVariants]: "A variant spelling is unmapped.",
  [AnalysisNotPoolable_Reason.Declined]: "The agent declined to pool.",
};

/** The analysis's findings, sorted by what the result draws from each. */
export type Findings = {
  pooled?: AnalysisPooledEstimate;
  heterogeneity?: AnalysisHeterogeneity;
  tables: AnalysisTable[];
  narrative?: string;
  notPoolable?: AnalysisNotPoolable;
  /** The server's cautions across every finding, each once. */
  cautions: AnalysisCaution_Kind[];
};

export function findingsOf(findings: readonly AnalysisFinding[]): Findings {
  const of = (kind: AnalysisFinding_Kind) => findings.find((f) => f.kind === kind);
  return {
    pooled: of(AnalysisFinding_Kind.PooledEstimate)?.pooledEstimate,
    heterogeneity: of(AnalysisFinding_Kind.Heterogeneity)?.heterogeneity,
    tables: findings.flatMap((f) => (f.kind === AnalysisFinding_Kind.Table && f.table ? [f.table] : [])),
    narrative: of(AnalysisFinding_Kind.Narrative)?.narrative?.text,
    notPoolable: of(AnalysisFinding_Kind.NotPoolable)?.notPoolable,
    cautions: [...new Set(findings.flatMap((f) => f.cautions))],
  };
}

/** The result's tabs, each from its finding: Forest from the pooled estimate,
 *  Heterogeneity, one per table under its title, and Data beside the forest. */
export type ResultTab = { value: string; label: string } & (
  | { kind: "forest" | "data"; pooled: AnalysisPooledEstimate }
  | { kind: "heterogeneity"; heterogeneity: AnalysisHeterogeneity }
  | { kind: "table"; table: AnalysisTable }
);

export function tabsOf({ pooled, heterogeneity, tables, notPoolable }: Findings): ResultTab[] {
  if (notPoolable) return [];
  return [
    ...(pooled ? [{ value: "forest", label: "Forest", kind: "forest" as const, pooled }] : []),
    ...(heterogeneity ? [{ value: "heterogeneity", label: "Heterogeneity", kind: "heterogeneity" as const, heterogeneity }] : []),
    ...tables.map((table, i) => ({ value: `table-${i}`, label: table.title, kind: "table" as const, table })),
    ...(pooled ? [{ value: "data", label: "Data", kind: "data" as const, pooled }] : []),
  ];
}

/** The pooling step's model, as its parameter is written: the `model` param of the step that pooled, else its call. */
export function modelOf(plan: readonly AnalysisStep[] | undefined, step: string | undefined): string | undefined {
  const pooling = plan?.find((s) => s.step === step);
  return pooling && (pooling.params.find((p) => p.name === "model")?.value ?? pooling.call);
}

/** The pooled estimate as its value line: "OR 1.80 (1.30–2.40)". */
export const estimateLine = (pooled: AnalysisPooledEstimate, values: Values) =>
  `${MEASURES[pooled.measure].short} ${resolve(values, pooled.estimate)} (${resolve(values, pooled.ci95Lower)}–${resolve(values, pooled.ci95Upper)})`;

/** What an analysis reads as on its tab, beneath its title. */
export function valueLine(analysis: Analysis): string {
  switch (analysis.status) {
    case Analysis_Status.Running:
      return "Running";
    case Analysis_Status.Failed:
      return "Failed";
    default: {
      const { pooled, notPoolable } = findingsOf(analysis.findings);
      return notPoolable ? "Not poolable" : pooled ? estimateLine(pooled, valuesOf(analysis)) : "Complete";
    }
  }
}

/** A table's cell as it reads: a label's text, or its value resolved. */
export const cellText = (table: AnalysisTable, row: AnalysisTable["rows"][number], i: number, values: Values) =>
  table.columns[i]?.role === AnalysisTable_Column_Role.Label ? (row.cells[i]?.text ?? "") : resolve(values, row.cells[i]?.value ?? "");
