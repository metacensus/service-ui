import type { AnalysisCounts } from "@metacensus/library-api";
import { Field, Label, Select } from "@metacensus/library-ui";
import type { RunData } from "./model";

/** The two fields a pooled-from-counts selection reads off each arm row. */
export const CountsPicker = ({ data, counts, onChange }: { data: RunData; counts: AnalysisCounts | undefined; onChange: (counts: AnalysisCounts) => void }) => {
  const shown = counts ?? data.defaultCounts;
  const pick = (key: keyof AnalysisCounts, label: string) => (
    <Field>
      <Label htmlFor={`counts-${key}`}>{label}</Label>
      <Select
        id={`counts-${key}`}
        value={shown?.[key] ?? ""}
        onChange={(event) => onChange({ events: "", total: "", ...shown, [key]: event.target.value })}
      >
        {!shown && <option value="" disabled>Choose a field</option>}
        {data.countFields.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </Select>
    </Field>
  );
  return (
    <div className="flex flex-col gap-2 p-2">
      {pick("events", "Events")}
      {pick("total", "Total")}
      {!counts && shown && (
        <button type="button" className="self-start text-sm underline" onClick={() => onChange(shown)}>
          Use {shown.events} and {shown.total}
        </button>
      )}
    </div>
  );
};

export const countsText = (counts: AnalysisCounts | undefined) => (counts ? `${counts.events} of ${counts.total}` : "Not set");
