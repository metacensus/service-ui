import { AnalysisSpec_Part } from "@metacensus/library-api";
import { Section, type SectionProps } from "../shell/section";

/** The studies the selection keeps. The counts are the saved revision's, which
 *  the server computes: a held exploration or a previewed proposal has none
 *  until it is saved. A study a proposal changes is keyed by its paper, as
 *  `changeOf(proposed, AnalysisSpec_Part.Study, paperId)` finds it. */
const Studies = ({ spec, proposed }: SectionProps) => {
  const inclusion = spec.latest?.preview?.inclusion;
  const changed = proposed?.some((change) => change.part === AnalysisSpec_Part.Study);
  return (
    <Section title="Studies">
      <p className="text-sm" data-proposed={changed || undefined}>
        {inclusion
          ? `${inclusion.studies} studies from ${inclusion.candidates} candidate rows in ${inclusion.papers} papers`
          : "The studies show once the selection is saved."}
      </p>
    </Section>
  );
};

export default Studies;
