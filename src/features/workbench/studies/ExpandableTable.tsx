import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { DataTable, type DataTableColumn } from "@metacensus/library-ui";

// stand-in: library-ui#611
/** DataTable rows that expand in place to a band of detail, with a per-row
 *  action: the shape library-ui#611 asks for. The first column holds the
 *  toggle, and the band opens beneath its content. */
export type ExpandableTableProps<R> = {
  label: string;
  rows: R[];
  /** The columns; the first holds each row's toggle and band. */
  columns: DataTableColumn<R>[];
  rowKey: (row: R) => string;
  /** What names a row's toggle: "Expand <name>". */
  rowLabel: (row: R) => string;
  /** The band beneath an open row. */
  detail: (row: R) => ReactNode;
  /** The action in the row's last cell. */
  action?: (row: R) => ReactNode;
  /** Keys open at first. */
  defaultExpanded?: string[];
  empty?: ReactNode;
};

export function ExpandableTable<R>({
  rows,
  columns,
  rowKey,
  rowLabel,
  detail,
  action,
  defaultExpanded = [],
  ...table
}: ExpandableTableProps<R>) {
  const [open, setOpen] = useState(() => new Set(defaultExpanded));
  const toggle = (key: string) =>
    setOpen((held) => {
      const next = new Set(held);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const [first, ...rest] = columns;
  const shown: DataTableColumn<R>[] = [
    ...(first
      ? [
          {
            ...first,
            render: (row: R) => {
              const key = rowKey(row);
              const expanded = open.has(key);
              return (
                <div className="flex flex-col gap-2">
                  <div className="flex items-start gap-2">
                    <button
                      type="button"
                      className="mt-0.5 shrink-0"
                      aria-expanded={expanded}
                      aria-label={`${expanded ? "Collapse" : "Expand"} ${rowLabel(row)}`}
                      onClick={() => toggle(key)}
                    >
                      {expanded ? <ChevronDown aria-hidden className="size-4" /> : <ChevronRight aria-hidden className="size-4" />}
                    </button>
                    <span>{first.render ? first.render(row) : String(first.value?.(row) ?? "")}</span>
                  </div>
                  {expanded && (
                    <div role="region" aria-label={`Data drawn from ${rowLabel(row)}`} className="max-w-[32rem] pl-6 font-normal">
                      {detail(row)}
                    </div>
                  )}
                </div>
              );
            },
          },
        ]
      : []),
    ...rest,
    ...(action ? [{ key: "action", header: "Action", render: action, value: () => "" }] : []),
  ];
  return (
    <div className="[&_td]:align-top">
      <DataTable rows={rows} columns={shown} rowKey={rowKey} {...table} />
    </div>
  );
}
