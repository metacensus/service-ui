import type { MethodologyCriterion, MethodologyOption } from "@metacensus/library-api";
import { Field, Label, RadioGroup, Textarea } from "@metacensus/library-ui";
import { useState, type ComponentProps } from "react";
import { asksReason, needsReason, type Draft } from "../model/review";

/** A scale's options as a choice's: a not-applicable option is one more choice, never a blank. */
export const choicesFrom = (options: readonly MethodologyOption[]) =>
  options.map(({ value, label, definition }) => ({
    value,
    label,
    description: definition,
  })) satisfies ComponentProps<typeof RadioGroup>["options"];

/** A criterion's reason, where the methodology asks one: each keystroke changes
 *  the walk, and leaving the field after a change saves it. It is required
 *  only where a submission needs it. */
export function ReasonField({
  id,
  criterion,
  answer,
  value,
  disabled,
  onChange,
}: {
  id: string;
  criterion: MethodologyCriterion;
  /** The answer's value the reason is for. */
  answer: string;
  value: string;
  disabled?: boolean;
  onChange: (reason: string, save: boolean) => void;
}) {
  const [edited, setEdited] = useState(false);
  if (!asksReason(criterion)) return null;
  const required = needsReason(criterion, answer);
  return (
    <Field>
      <Label htmlFor={id}>{required ? "Its reason" : "Its reason (optional)"}</Label>
      <Textarea
        id={id}
        required={required}
        disabled={disabled}
        value={value}
        onChange={(event) => {
          setEdited(true);
          onChange(event.target.value, false);
        }}
        onBlur={() => {
          if (!edited) return;
          setEdited(false);
          onChange(value, true);
        }}
      />
    </Field>
  );
}

/** One criterion answered: its options, its reason where the methodology asks
 *  one, and its guidance on demand. A choice saves at once. */
export function CriterionAnswer({
  name,
  criterion,
  options,
  draft,
  disabled,
  onChange,
}: {
  /** Unique on the page: names the radios and ids the reason. */
  name: string;
  criterion: MethodologyCriterion;
  options: readonly MethodologyOption[];
  draft: Draft;
  disabled?: boolean;
  onChange: (change: Partial<Draft>, save: boolean) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <RadioGroup
        label={`${criterion.prompt}${criterion.required ? "" : " (optional)"}`}
        name={name}
        options={choicesFrom(options)}
        value={draft.value || null}
        disabled={disabled}
        onChange={(value) => onChange({ value }, true)}
      />
      <ReasonField
        id={`${name}:reason`}
        criterion={criterion}
        answer={draft.value}
        value={draft.reason}
        disabled={disabled}
        onChange={(reason, save) => onChange({ reason }, save)}
      />
      {criterion.guidance && (
        <details className="text-sm">
          <summary>How to answer it</summary>
          <p>{criterion.guidance}</p>
        </details>
      )}
    </div>
  );
}
