import { AnalysisSpec_Part } from "@metacensus/library-api";
import { changeOf, Section, type SectionProps } from "../shell/section";

/** The agent's half of the plan: each step as its call and parameters. A step
 *  a proposal changes carries the change's kind in `data-proposed`. */
const ModelSteps = ({ view, proposed }: SectionProps) => (
  <Section title="Agent's model">
    {view.content.plan.length === 0 ? (
      <p className="text-sm">No steps yet. The agent proposes them in the chat.</p>
    ) : (
      <ol className="flex flex-col gap-1 text-sm">
        {view.content.plan.map((step) => (
          <li key={step.step} data-proposed={changeOf(proposed, AnalysisSpec_Part.Step, step.step)?.kind}>
            <code className="rounded bg-(--wb-code) px-1">
              {step.call}({step.params.map((p) => `${p.name}=${p.value}`).join(", ")})
            </code>
          </li>
        ))}
      </ol>
    )}
  </Section>
);

export default ModelSteps;
