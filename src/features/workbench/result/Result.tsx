import { Section, type SectionProps } from "../shell/section";

/** The result of a run of the confirmed studies. */
const Result = (_: SectionProps) => (
  <Section title="Result">
    <p className="text-sm">No result yet. Confirm the studies and run them to see one here.</p>
  </Section>
);

export default Result;
