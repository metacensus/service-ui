import { Checkbox, Field, Input, Label, RadioGroup, Textarea } from "@metacensus/library-ui";
import type { ProtocolElement } from "./model";

type Props = {
  element: ProtocolElement;
  values: string[];
  onChange: (values: string[]) => void;
};

/** An element's input, as its type asks. */
export function ElementInput({ element, values, onChange }: Props) {
  const { type, name, placeholder, required, options } = element;
  const label = required ? `${element.label} (required)` : element.label;
  const choices = options.map((option) => ({ value: option.value, label: option.name }));
  const one = values[0] ?? "";
  const set = (value: string) => onChange(value === "" ? [] : [value]);

  if (type === "Radio")
    return (
      <RadioGroup label={label} name={name} options={choices} value={one || null} onChange={set} />
    );
  // library-ui's one checkbox group is ChoiceCards, whose options each need a
  // description, so its Checkboxes sit in RadioGroup's frame.
  if (type === "Checkbox")
    return (
      <fieldset className="mc-radio-group">
        <legend className="mc-label">{label}</legend>
        {choices.map((choice) => (
          <Checkbox
            key={choice.value}
            name={name}
            value={choice.value}
            label={choice.label}
            checked={values.includes(choice.value)}
            onChange={(event) =>
              onChange(
                choices
                  .map((c) => c.value)
                  .filter((v) =>
                    v === choice.value ? event.target.checked : values.includes(v),
                  ),
              )
            }
          />
        ))}
      </fieldset>
    );

  const control = {
    name,
    required,
    placeholder: placeholder || undefined,
    value: one,
    onChange: (event: { target: { value: string } }) => set(event.target.value),
  };
  return (
    <Field>
      <Label>{label}</Label>
      {type === "Textarea" ? (
        <Textarea {...control} />
      ) : (
        <Input
          {...control}
          type={type === "Number" ? "number" : type === "Date" ? "date" : "text"}
          step={type === "Number" ? "any" : undefined}
        />
      )}
    </Field>
  );
}
