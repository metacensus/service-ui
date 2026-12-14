import { Section, type SectionProps } from "../shell/section";

/** The studies the selection keeps, as the latest revision's preview counts them. */
const Studies = ({ spec }: SectionProps) => {
  const inclusion = spec.latest?.preview?.inclusion;
  return (
    <Section title="Studies">
      <p className="text-sm">
        {inclusion
          ? `${inclusion.studies} studies from ${inclusion.candidates} candidate rows in ${inclusion.papers} papers`
          : "The studies show once the selection is saved."}
      </p>
    </Section>
  );
};

export default Studies;
