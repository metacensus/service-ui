import { useState } from "react";
import type { AnalysisCounts } from "@metacensus/library-api";
import { Field, Label, Select } from "@metacensus/library-ui";
import type { RunData } from "./model";

/** The two fields a pooled-from-counts selection reads off each arm row. A
 *  selection holds both or neither, so a first pick with no default waits for
 *  the second, and "No counts" clears the pair. */
export const CountsPicker = ({
  data,
  counts,
  onChange,
}: {
  data: RunData;
  counts: AnalysisCounts | undefined;
  onChange: (counts: AnalysisCounts | undefined) => void;
}) => {
  const shown = counts ?? data.defaultCounts;
  const [waiting, setWaiting] = useState<Partial<AnalysisCounts>>({});
  const held = { ...shown, ...waiting };
  const pick = (key: keyof AnalysisCounts, label: string) => (
    <Field>
      <Label htmlFor={`counts-${key}`}>{label}</Label>
      <Select
        id={`counts-${key}`}
        value={held[key] ?? ""}
        onChange={(event) => {
          const next = { ...held, [key]: event.target.value };
          if (next.events && next.total) {
            setWaiting({});
            onChange({ events: next.events, total: next.total });
          } else setWaiting(next);
        }}
      >
        {!held[key] && <option value="" disabled>Choose a field</option>}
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
      {!counts && data.defaultCounts && (
        <button type="button" className="self-start text-sm underline" onClick={() => onChange(data.defaultCounts)}>
          Use {data.defaultCounts.events} and {data.defaultCounts.total}
        </button>
      )}
      {counts && (
        <button type="button" className="self-start text-sm underline" onClick={() => onChange(undefined)}>
          No counts
        </button>
      )}
    </div>
  );
};

export const countsText = (counts: AnalysisCounts | undefined) => (counts ? `${counts.events} of ${counts.total}` : "Not set");
