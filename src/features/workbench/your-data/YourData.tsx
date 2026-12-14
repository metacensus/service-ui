import { AnalysisFilter_Operator, AnalysisMeasure_Kind, AnalysisSpec_Part, type AnalysisFilter } from "@metacensus/library-api";
import { changeOf, Section, type SectionProps } from "../shell/section";

const MEASURES: Record<AnalysisMeasure_Kind, string> = {
  [AnalysisMeasure_Kind.Unspecified]: "Not set",
  [AnalysisMeasure_Kind.OddsRatio]: "Odds ratio",
  [AnalysisMeasure_Kind.RiskRatio]: "Risk ratio",
};

const keeps = (filter: AnalysisFilter | undefined) =>
  filter
    ? `${filter.field} ${filter.operator === AnalysisFilter_Operator.NotIn ? "is not" : "is"} ${filter.values.join(", ")}`
    : "Not set";

/** The member's half of the plan: the run and the rows its selection keeps.
 *  A clause a proposal changes carries the change's kind in `data-proposed`. */
const YourData = ({ view, proposed }: SectionProps) => {
  const selection = view.content.selection;
  const clauses: [string, string, AnalysisSpec_Part, string?][] = [
    ["Outcome", keeps(selection?.outcome), AnalysisSpec_Part.Outcome],
    ["Exposure", keeps(selection?.exposure), AnalysisSpec_Part.Exposure],
    ["Comparator", keeps(selection?.comparator), AnalysisSpec_Part.Comparator],
    ["Measure", MEASURES[selection?.measure ?? AnalysisMeasure_Kind.Unspecified], AnalysisSpec_Part.Measure],
    ...(selection?.filters ?? []).map((filter): [string, string, AnalysisSpec_Part, string] => [
      "Filter",
      keeps(filter),
      AnalysisSpec_Part.Filter,
      filter.field,
    ]),
  ];
  return (
    <Section title="Your data">
      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
        {clauses.map(([name, value, part, key], i) => (
          <div key={i} className="contents" data-proposed={changeOf(proposed, part, key)?.kind}>
            <dt className="font-medium">{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
};

export default YourData;
