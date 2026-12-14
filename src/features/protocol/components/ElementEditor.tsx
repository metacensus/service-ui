import {
  Button,
  Checkbox,
  CloseIcon,
  Field,
  IconButton,
  Input,
  Label,
  PlusIcon,
  Select,
} from "@metacensus/library-ui";

import {
  addOption,
  ELEMENT_TYPES,
  hasOptions,
  hasPlaceholder,
  relabel,
  relabelOption,
  removeOption,
  retype,
  revalueOption,
  TYPE_LABELS,
  type ProtocolElement,
  type ProtocolElement_Type,
} from "../model/protocol";

/** One element's fields; options only for the types that choose among them. */
export function ElementEditor({
  element,
  onChange,
}: {
  element: ProtocolElement;
  onChange: (element: ProtocolElement) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <Label>Type</Label>
          <Select
            value={element.type}
            onChange={(event) =>
              onChange(retype(element, event.target.value as ProtocolElement_Type))
            }
          >
            {ELEMENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {TYPE_LABELS[type]}
              </option>
            ))}
          </Select>
        </Field>
        <Field>
          <Label>Label</Label>
          <Input
            autoComplete="off"
            value={element.label}
            onChange={(event) => onChange(relabel(element, event.target.value))}
          />
        </Field>
        <Field className="sm:col-span-2" description="What this answer is called in the results. It follows the label unless you change it.">
          <Label>Name</Label>
          <Input
            autoComplete="off"
            value={element.name}
            onChange={(event) => onChange({ ...element, name: event.target.value })}
          />
        </Field>
        {hasPlaceholder(element.type) && (
          <Field>
            <Label>Placeholder</Label>
            <Input
              autoComplete="off"
              value={element.placeholder}
              onChange={(event) =>
                onChange({ ...element, placeholder: event.target.value })
              }
            />
          </Field>
        )}
      </div>
      <Checkbox
        label="Required"
        checked={element.required}
        onChange={(event) => onChange({ ...element, required: event.target.checked })}
      />
      {hasOptions(element.type) && (
        <fieldset className="flex flex-col gap-3">
          <legend className="mc-label">Options</legend>
          {element.options.map((option, index) => (
            <div key={index} className="flex flex-wrap items-end gap-3">
              <Field className="min-w-64 flex-1">
                <Label>Option {index + 1} label</Label>
                <Input
                  autoComplete="off"
                  value={option.label}
                  onChange={(event) =>
                    onChange(relabelOption(element, index, event.target.value))
                  }
                />
              </Field>
              <Field
                className="min-w-64 flex-1"
                description="Saved when this option is chosen. It follows the label unless you change it."
              >
                <Label>Option {index + 1} value</Label>
                <Input
                  autoComplete="off"
                  value={option.value}
                  onChange={(event) =>
                    onChange(revalueOption(element, index, event.target.value))
                  }
                />
              </Field>
              <IconButton
                type="button"
                icon={<CloseIcon />}
                label={`Remove option ${index + 1}`}
                onClick={() => onChange(removeOption(element, index))}
              />
            </div>
          ))}
          <div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onChange(addOption(element))}
            >
              <PlusIcon /> Add option
            </Button>
          </div>
        </fieldset>
      )}
    </div>
  );
}
