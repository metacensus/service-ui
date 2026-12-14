import { useId, type ReactNode } from "react";
import type { AnalysisSpec_Part } from "@metacensus/library-api";
import type { SpecView } from "../spec/model";
import type { SpecHandle } from "../spec/useSpec";

/** What a previewed proposal changes in a section: the parts of the spec it touches. */
export type Proposed = { parts: ReadonlySet<AnalysisSpec_Part> };

/** Wraps a sourced value in what opens its source. `reference` names the value,
 *  as `receipt.values[].ref` or a row's cell names it. */
export type SourceSlot = (props: { reference: string; children: ReactNode }) => ReactNode;

/** Every section's props. A section renders `view`, the spec in view, and
 *  writes only through `spec`. The canvas passes `proposed` while a proposal
 *  is previewed, and `source` where sources open; a section draws its sourced
 *  values through `source` when it is given. */
export type SectionProps = {
  view: SpecView;
  spec: SpecHandle;
  proposed?: Proposed;
  source?: SourceSlot;
};

/** A section of the canvas: a titled region. */
export const Section = ({ title, children }: { title: string; children: ReactNode }) => {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
};
