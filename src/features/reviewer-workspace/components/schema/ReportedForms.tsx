import type { ReportedForm } from "../../data/api-schema";

const count = (cells: number) =>
  `${cells.toLocaleString("en-US")} ${cells === 1 ? "cell" : "cells"}`;

/** A label's reported forms: each printed spelling with its cell count. */
export function ReportedForms({ forms }: { forms: ReportedForm[] | undefined }) {
  return (
    <div className="mt-3" data-testid="reported-forms">
      <h4 className="text-xs font-bold uppercase text-muted-foreground">
        Reported forms
      </h4>
      {forms === undefined ? (
        <p className="mt-1 text-sm text-muted-foreground">
          No cell of the results read carries this label.
        </p>
      ) : (
        <ul className="mt-1 space-y-1">
          {forms.map((form) => (
            <li
              className="flex items-baseline justify-between gap-3 text-sm"
              data-form={form.printed}
              key={form.printed}
            >
              {form.printed === "" ? (
                <span className="text-muted-foreground">
                  printed form not recorded
                </span>
              ) : (
                <span className="font-mono text-foreground [overflow-wrap:anywhere]">
                  {form.printed}
                </span>
              )}
              <span className="shrink-0 text-xs text-muted-foreground">
                {count(form.cells)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
