import { Chip, Field, Label, Select } from "@metacensus/library-ui";
import { SANDBOXES, sandboxOf, type Sandbox } from "../entry/model";

/** The sandbox as a chip marked fixed, or, until one is chosen, the choice. */
const SandboxChip = ({ sandbox, onChoose }: { sandbox: Sandbox | undefined; onChoose: (sandbox: Sandbox) => void }) => {
  if (sandbox)
    return (
      <Chip family="grey" title="The sandbox is fixed for this exploration.">
        {SANDBOXES.find((s) => s.value === sandbox)?.label} · fixed
      </Chip>
    );
  return (
    <Field className="flex-row items-center gap-2">
      <Label>Sandbox</Label>
      <Select
        defaultValue=""
        onChange={(event) => {
          const chosen = sandboxOf(event.target.value);
          if (chosen) onChoose(chosen);
        }}
      >
        <option value="" disabled>
          Choose
        </option>
        {SANDBOXES.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </Select>
    </Field>
  );
};

export default SandboxChip;
