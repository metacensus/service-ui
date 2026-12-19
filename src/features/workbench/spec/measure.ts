import { AnalysisMeasure_Kind, type AnalysisStep } from "@metacensus/library-api";
import type { SpecPatch } from "./model";

/** How the Workbench names each measure. */
export const MEASURES: Record<AnalysisMeasure_Kind, string> = {
  [AnalysisMeasure_Kind.Unspecified]: "Not set",
  [AnalysisMeasure_Kind.OddsRatio]: "Odds ratio",
  [AnalysisMeasure_Kind.RiskRatio]: "Risk ratio",
};

/** The value the stats library's `measure` parameter takes for each measure. */
export const MEASURE_PARAM: Record<AnalysisMeasure_Kind, string> = {
  [AnalysisMeasure_Kind.Unspecified]: "",
  [AnalysisMeasure_Kind.OddsRatio]: "odds_ratio",
  [AnalysisMeasure_Kind.RiskRatio]: "risk_ratio",
};

const KNOWN = Object.values(MEASURE_PARAM).filter(Boolean);

const isEffectSizes = (step: AnalysisStep) => step.call === "effect_sizes";
const measureOf = (step: AnalysisStep) => step.params.find((param) => param.name === "measure")?.value;

/** An `effect_sizes` step whose `measure` is not the selection's. */
export type Mismatch = { step: string; has: string; wants: string };

/** The `effect_sizes` steps that name a measure other than `measure`'s. A step that names none is not compared. */
export const mismatches = (plan: readonly AnalysisStep[], measure: AnalysisMeasure_Kind): Mismatch[] =>
  measure === AnalysisMeasure_Kind.Unspecified
    ? []
    : plan.flatMap((step) => {
        const has = isEffectSizes(step) ? measureOf(step) : undefined;
        return has !== undefined && has !== MEASURE_PARAM[measure] ? [{ step: step.step, has, wants: MEASURE_PARAM[measure] }] : [];
      });

/** The plan with each `effect_sizes` step's measure set to `measure`'s, where the step names one of the two the library
 *  knows. A step with another value is a member's or the agent's own edit: it stays as written, in `left`. */
export function retargeted(plan: readonly AnalysisStep[], measure: AnalysisMeasure_Kind) {
  const updated: string[] = [];
  const left: Mismatch[] = [];
  const next = plan.map((step) => {
    const has = isEffectSizes(step) ? measureOf(step) : undefined;
    if (has === undefined || has === MEASURE_PARAM[measure]) return step;
    if (!KNOWN.includes(has)) {
      left.push({ step: step.step, has, wants: MEASURE_PARAM[measure] });
      return step;
    }
    updated.push(step.step);
    return { ...step, params: step.params.map((param) => (param.name === "measure" ? { ...param, value: MEASURE_PARAM[measure] } : param)) };
  });
  return { plan: next, updated, left };
}

const stepsText = (keys: string[]) => `${keys.length === 1 ? "step" : "steps"} ${keys.join(", ")}`;

/** What a change of measure writes, and what it tells the member: the selection's new measure with the plan's
 *  `effect_sizes` steps following it, the old and new measure, the steps changed and the steps left as written. */
export function measureChange(plan: readonly AnalysisStep[], before: AnalysisMeasure_Kind, measure: AnalysisMeasure_Kind) {
  const { plan: next, updated, left } = retargeted(plan, measure);
  const patch: SpecPatch = { selection: { measure }, ...(updated.length > 0 ? { plan: next } : {}) };
  const note = [
    `Measure changed from ${MEASURES[before]} to ${MEASURES[measure]}.`,
    updated.length > 0 && `The plan's ${stepsText(updated)} (effect_sizes) now ${updated.length === 1 ? "computes" : "compute"} ${MEASURE_PARAM[measure]}.`,
    left.length > 0 && `Left as written: ${stepsText(left.map((l) => l.step))}, which name${left.length === 1 ? "s" : ""} ${left.map((l) => l.has).join(", ")}. See Agent's model.`,
  ]
    .filter(Boolean)
    .join(" ");
  return { patch, note };
}
