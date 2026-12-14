import { Button } from "@metacensus/library-ui";
import type { SpecContent } from "../spec/model";
import { MEASURES } from "./model";

/** Each half of the plan as one line: the member's clauses, and the agent's steps as written. */
export function planLines({ selection, plan }: SpecContent): { data: string; model: string } {
  const clauses = [selection?.outcome, selection?.exposure, selection?.comparator].flatMap((clause) =>
    clause ? [`${clause.field} ${clause.values.join(", ")}`] : [],
  );
  const filters = selection?.filters.length ?? 0;
  return {
    data: [...clauses, selection && MEASURES[selection.measure].name, filters > 0 && `${filters} more ${filters === 1 ? "filter" : "filters"}`]
      .filter(Boolean)
      .join(" · "),
    model: plan.map((step) => `${step.call}(${step.params.map((p) => `${p.name}=${p.value}`).join(", ")})`).join(" · ") || "No steps",
  };
}

/** The plan folded while a result is in view: one line per half, and **Show plan** to open it. */
export function PlanFold({ content, onShow }: { content: SpecContent; onShow: () => void }) {
  const lines = planLines(content);
  return (
    <div role="group" aria-label="Plan" className="flex flex-col gap-1 text-sm">
      <p>
        <span className="font-semibold">Your data</span> · {lines.data}
      </p>
      <p>
        <span className="font-semibold">Agent's model</span> · {lines.model}
      </p>
      <Button variant="text" size="compact" className="w-fit" onClick={onShow}>
        Show plan
      </Button>
    </div>
  );
}
