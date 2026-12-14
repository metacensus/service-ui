import { Section, type SectionProps } from "../shell/section";

/** The results this exploration keeps, one per run. */
const Shelf = (_: SectionProps) => (
  <Section title="Results">
    <p className="text-sm">Each result you keep sits here.</p>
  </Section>
);

export default Shelf;
