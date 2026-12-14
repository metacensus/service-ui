import { useState } from "react";
import { AnalysisSpec_Part, type AnalysisStep } from "@metacensus/library-api";
import { Button, Drawer, Popover, Prose } from "@metacensus/library-ui";
import type { Marks } from "../proposals/model";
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
 *  carries the change's kind in `data-proposed`, and what it was beneath. At
 *  rest, `marks` dots what the live proposal touches and flashes what an
 *  Apply wrote. */
const ModelSteps = ({ view, spec, proposed, marks, chat }: SectionProps & { marks?: Marks }) => (
  <Section title="Agent's model">
    <p className="text-sm">{CAPTION}</p>
    {view.content.plan.length === 0 ? (
      <p className="text-sm">{NO_PLAN}</p>
    ) : (
      <ol className="flex list-inside list-decimal flex-col gap-1 text-sm">
        {view.content.plan.map((step, i) => {
          const change = changeOf(proposed, AnalysisSpec_Part.Step, step.step);
          const was = change && spec.latest?.plan.find((saved) => saved.step === step.step);
          return (
            <li
              key={step.step}
              data-proposed={change?.kind}
              data-applied={changeOf(marks?.applied, AnalysisSpec_Part.Step, step.step) ? "" : undefined}
            >
              <Step step={step} position={i + 1} chat={chat} />
              {!change && changeOf(marks?.pending, AnalysisSpec_Part.Step, step.step) && (
                <span role="img" aria-label="A proposal is pending" className="ml-2 inline-block size-2 rounded-full bg-(--wb-agent)" />
              )}
              {was && <span className="block text-xs">was {callOf(was)}</span>}
            </li>
          );
        })}
      </ol>
    )}
  </Section>
);

export default ModelSteps;
