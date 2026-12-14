import { Button, DataTable, Drawer, type DataTableColumn } from "@metacensus/library-ui";
import type { HistoryRow } from "./history";

export type AllResultsProps = {
  open: boolean;
  onClose: () => void;
  rows: HistoryRow[];
  /** The ids that can be ticked: the results that have ended and not failed. */
  comparable: ReadonlySet<string>;
  ticked: readonly string[];
  onTicked: (ids: readonly string[]) => void;
  most: number;
  onCompare: () => void;
};

const COLUMNS: DataTableColumn<HistoryRow>[] = [
  { key: "number", header: "Result" },
  { key: "changed", header: "What changed" },
  { key: "headline", header: "Headline" },
  { key: "k", header: "k" },
  { key: "iSquared", header: "I²" },
  { key: "by", header: "By" },
  { key: "when", header: "When" },
];

// stand-in: library-ui#613
/** Every result of the exploration in a drawer on the end edge, a row each,
 *  ticked to compare as the shelf's tabs are. */
export function AllResults({ open, onClose, rows, comparable, ticked, onTicked, most, onCompare }: AllResultsProps) {
  return (
    <Drawer open={open} onClose={onClose} title={`All results (${rows.length})`} className="w-[480px]">
      <div className="flex flex-col gap-4">
        <DataTable
          label="All results"
          rows={rows}
          columns={COLUMNS}
          rowKey={(row) => row.id}
          filterLabel=""
          selectable
          selected={[...ticked]}
          onSelectedChange={(keys) => {
            const kept = ticked.filter((id) => keys.includes(id));
            const added = keys.map(String).filter((id) => comparable.has(id) && !kept.includes(id));
            onTicked([...kept, ...added].slice(0, most));
          }}
        />
        <Button variant="secondary" className="self-start" disabled={ticked.length < 2} onClick={onCompare}>
          Compare
        </Button>
      </div>
    </Drawer>
  );
}
