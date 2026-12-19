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

/** What a fit says when another analysis of its spec had already completed, which the server knows and the app cannot say anyone looked at. */
export const AFTER_EARLIER_RESULT = "after an earlier result was available";

/** The caution the app adds when the last fit's plan was set after an earlier result was available. */
export const PLAN_AFTER_EARLIER_RESULT = `This plan was set ${AFTER_EARLIER_RESULT}.`;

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

/** One pooled estimate with the heterogeneity of its own. */
export type Estimate = { pooled: AnalysisPooledEstimate; heterogeneity?: AnalysisHeterogeneity };

/** The analysis's findings, sorted by what the result draws from each. */
export type Findings = {
  /** Every pooled estimate in the findings' order, each with its own heterogeneity. */
  estimates: Estimate[];
  /** The first pooled estimate, which is the headline of a result with several. */
  pooled?: AnalysisPooledEstimate;
  /** The first estimate's heterogeneity. */
  heterogeneity?: AnalysisHeterogeneity;
  tables: AnalysisTable[];
  narrative?: string;
  notPoolable?: AnalysisNotPoolable;
  /** The server's cautions across every finding, each once. */
  cautions: AnalysisCaution_Kind[];
};

/** Whether the findings say the studies do not pool and hold no estimate. */
export const notPoolableOnly = ({ estimates, notPoolable }: Findings) => notPoolable !== undefined && estimates.length === 0;

/** The plan step a heterogeneity step reads, from its `pool` parameter. */
const poolOf = (plan: readonly AnalysisStep[] | undefined, { step }: AnalysisHeterogeneity) =>
  plan?.find((s) => s.step === step)?.params.find((p) => p.name === "pool")?.value;

/** The findings sorted. A heterogeneity belongs to the pool its step's `pool` parameter names, which `plan` holds; with one estimate and no plan to say otherwise, to it. */
export function findingsOf(findings: readonly AnalysisFinding[], plan?: readonly AnalysisStep[]): Findings {
  const of = (kind: AnalysisFinding_Kind) => findings.find((f) => f.kind === kind);
  const pools = findings.flatMap((f) => (f.kind === AnalysisFinding_Kind.PooledEstimate && f.pooledEstimate ? [f.pooledEstimate] : []));
  const spreads = findings.flatMap((f) => (f.kind === AnalysisFinding_Kind.Heterogeneity && f.heterogeneity ? [f.heterogeneity] : []));
  const estimates = pools.map((pooled) => ({
    pooled,
    heterogeneity: spreads.find((h) => poolOf(plan, h) === pooled.step) ?? (pools.length === 1 ? spreads[0] : undefined),
  }));
  return {
    estimates,
    pooled: estimates[0]?.pooled,
    heterogeneity: estimates[0]?.heterogeneity,
    tables: findings.flatMap((f) => (f.kind === AnalysisFinding_Kind.Table && f.table ? [f.table] : [])),
    narrative: of(AnalysisFinding_Kind.Narrative)?.narrative?.text,
    notPoolable: of(AnalysisFinding_Kind.NotPoolable)?.notPoolable,
    cautions: [...new Set(findings.flatMap((f) => f.cautions))],
  };
}

/** The result's tabs, each from its finding: Forest from each pooled estimate,
 *  its Heterogeneity, one per table under its title, and Data beside the forest.
 *  With several estimates each tab of one names its step. */
export type ResultTab = { value: string; label: string } & (
  | { kind: "forest" | "data"; pooled: AnalysisPooledEstimate }
  | { kind: "heterogeneity"; heterogeneity: AnalysisHeterogeneity }
  | { kind: "table"; table: AnalysisTable }
);

export function tabsOf({ estimates, tables, notPoolable }: Findings): ResultTab[] {
  if (notPoolable && estimates.length === 0) return [];
  const several = estimates.length > 1;
  const of = (label: string, { pooled }: Estimate) => (several ? `${label} · ${pooled.step}` : label);
  const at = (value: string, { pooled }: Estimate) => (several ? `${value}-${pooled.step}` : value);
  return [
    ...estimates.map((e) => ({ value: at("forest", e), label: of("Forest", e), kind: "forest" as const, pooled: e.pooled })),
    ...estimates.flatMap((e) =>
      e.heterogeneity ? [{ value: at("heterogeneity", e), label: of("Heterogeneity", e), kind: "heterogeneity" as const, heterogeneity: e.heterogeneity }] : [],
    ),
    ...tables.map((table, i) => ({ value: `table-${i}`, label: table.title, kind: "table" as const, table })),
    ...estimates.map((e) => ({ value: at("data", e), label: of("Data", e), kind: "data" as const, pooled: e.pooled })),
  ];
}

const METHODS: Record<string, string> = { fixed_effect: "Fixed effect", random_effects: "Random effects" };
const ESTIMATORS: Record<string, string> = { reml: "REML", dersimonian_laird: "DerSimonian-Laird" };

/** The pooling step's model in words, from its `method` parameter and, for random effects, its `tau_squared`: "Random effects (REML)". A step that names no method reads as its call. */
export function modelOf(plan: readonly AnalysisStep[] | undefined, step: string | undefined): string | undefined {
  const pooling = plan?.find((s) => s.step === step);
  if (!pooling) return undefined;
  const param = (name: string) => pooling.params.find((p) => p.name === name)?.value;
  const method = param("method");
  if (!method) return pooling.call;
  const estimator = param("tau_squared");
  return `${METHODS[method] ?? method}${estimator ? ` (${ESTIMATORS[estimator] ?? estimator})` : ""}`;
}

/** The pooled estimate as its value line: "OR 1.80 (1.30–2.40)". */
export const estimateLine = (pooled: AnalysisPooledEstimate, values: Values) =>
  `${MEASURES[pooled.measure].short} ${resolve(values, pooled.estimate)} (${resolve(values, pooled.ci95Lower)}–${resolve(values, pooled.ci95Upper)})`;

/** How many estimates beyond the headline: " +1 more", nothing for none. */
export const moreLine = (more: number) => (more > 0 ? ` +${more} more` : "");

/** What an analysis reads as on its tab, beneath its title. */
export function valueLine(analysis: Analysis): string {
  switch (analysis.status) {
    case Analysis_Status.Running:
      return "Running";
    case Analysis_Status.Failed:
      return "Failed";
    default: {
      const { pooled, estimates, notPoolable } = findingsOf(analysis.findings);
      return pooled ? `${estimateLine(pooled, valuesOf(analysis))}${moreLine(estimates.length - 1)}` : notPoolable ? "Not poolable" : "Complete";
    }
  }
}

/** A table's cell as it reads: a label's text, or its value resolved. */
export const cellText = (table: AnalysisTable, row: AnalysisTable["rows"][number], i: number, values: Values) =>
  table.columns[i]?.role === AnalysisTable_Column_Role.Label ? (row.cells[i]?.text ?? "") : resolve(values, row.cells[i]?.value ?? "");
