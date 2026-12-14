import { useState } from "react";
import { AnalysisSpec_Part, type AnalysisStep } from "@metacensus/library-api";
import { Button, Drawer, Popover, Prose } from "@metacensus/library-ui";
import { changeOf, Section, type SectionChat, type SectionProps } from "../shell/section";
import { askToChange, callOf, codeOf, quoteOf } from "./steps";

export const CAPTION = "Steps the agent chose. Click a step for why; ask to change it.";
export const NO_PLAN = "The agent sets these steps.";

/** One step: its call opens a popover with its why and what the member can do
 *  with it. The drawer is the parent's, since the popover closes when it
 *  loses focus. */
const Step = ({ step, position, chat }: { step: AnalysisStep; position: number; chat: SectionChat }) => {
  const [code, setCode] = useState(false);
  return (
    <>
      <Popover trigger={<code className="text-left">{callOf(step)}</code>} variant="text" className="max-w-sm">
        <div className="flex flex-col gap-3 p-3">
          <Prose size="compact">
            <p>{step.why || "The agent has not said why."}</p>
          </Prose>
          <div className="flex flex-wrap gap-2">
            <Button size="compact" variant="secondary" onClick={() => chat.fill(askToChange(step, position))}>
              Ask to change
            </Button>
            <Button size="compact" variant="secondary" onClick={() => setCode(true)}>
              View code
            </Button>
            <Button size="compact" variant="secondary" onClick={() => chat.explain(quoteOf(step, position))}>
              Explain this
            </Button>
          </div>
        </div>
      </Popover>
      {/* stand-in: library-ui#613 (the non-modal drawer) */}
      <Drawer open={code} onClose={() => setCode(false)} title={`Step ${position}`}>
        <pre className="text-sm whitespace-pre-wrap">
          <code>{codeOf(step)}</code>
        </pre>
      </Drawer>
    </>
  );
};

/** The agent's half of the plan: each step as its call and parameters. The
 *  view already holds a previewed proposal's steps; one a proposal changes
 *  carries the change's kind in `data-proposed`. */
const ModelSteps = ({ view, proposed, chat }: SectionProps) => (
  <Section title="Agent's model">
    <p className="text-sm">{CAPTION}</p>
    {view.content.plan.length === 0 ? (
      <p className="text-sm">{NO_PLAN}</p>
    ) : (
      <ol className="flex list-inside list-decimal flex-col gap-1 text-sm">
        {view.content.plan.map((step, i) => (
          <li key={step.step} data-proposed={changeOf(proposed, AnalysisSpec_Part.Step, step.step)?.kind}>
            <Step step={step} position={i + 1} chat={chat} />
          </li>
        ))}
      </ol>
    )}
  </Section>
);

export default ModelSteps;
