import { AnalysisFilter_Operator, AnalysisMeasure_Kind, type AnalysisFilter } from "@metacensus/library-api";
import { Section, type SectionProps } from "../shell/section";

const MEASURES: Record<AnalysisMeasure_Kind, string> = {
  [AnalysisMeasure_Kind.Unspecified]: "Not set",
  [AnalysisMeasure_Kind.OddsRatio]: "Odds ratio",
  [AnalysisMeasure_Kind.RiskRatio]: "Risk ratio",
};

const keeps = (filter: AnalysisFilter | undefined) =>
  filter
    ? `${filter.field} ${filter.operator === AnalysisFilter_Operator.NotIn ? "is not" : "is"} ${filter.values.join(", ")}`
    : "Not set";

/** The member's half of the plan: the run and the rows its selection keeps. */
const YourData = ({ view }: SectionProps) => {
  const selection = view.content.selection;
  const clauses = [
    ["Outcome", keeps(selection?.outcome)],
    ["Exposure", keeps(selection?.exposure)],
    ["Comparator", keeps(selection?.comparator)],
    ["Measure", MEASURES[selection?.measure ?? AnalysisMeasure_Kind.Unspecified]],
    ...(selection?.filters ?? []).map((filter) => ["Filter", keeps(filter)]),
  ];
  return (
    <Section title="Your data">
      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
        {clauses.map(([name, value], i) => (
          <div key={i} className="contents">
            <dt className="font-medium">{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
};

export default YourData;
