import type { Analysis } from "@metacensus/library-api";
import { cn } from "@/lib/utils";
import { valueLine } from "../result/model";
import { isRunning } from "../run/query";
import { Section, type SectionProps } from "../shell/section";
import type { ShelfState } from "./useShelf";

export type ShelfTab = { id: string; title: string; value: string; running: boolean };

/** One tab per analysis of the exploration, numbered oldest first. */
export const shelfTabs = (analyses: readonly Analysis[]): ShelfTab[] =>
  analyses.map((analysis, i) => ({ id: analysis.id, title: `Result ${i + 1}`, value: valueLine(analysis), running: isRunning(analysis) }));

export type ShelfViewProps = { tabs: readonly ShelfTab[]; selected: string | undefined; onSelect: (id: string) => void };

// stand-in: library-ui#612
/** Tabs that each hold a title over a value line, a running one with a progress line beneath. */
export function ShelfView({ tabs, selected, onSelect }: ShelfViewProps) {
  return (
    <Section title="Results">
      <div className="min-h-16">
        {tabs.length === 0 ? (
          <p className="text-sm">Each result you run sits here.</p>
        ) : (
          <div role="tablist" aria-label="Results" className="flex flex-wrap gap-1 border-b border-(--mc-hairline)">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={tab.id === selected}
                onClick={() => onSelect(tab.id)}
                className={cn(
                  "relative flex flex-col items-start border-b-2 border-transparent px-3 pt-1 pb-2 text-left",
                  tab.id === selected && "border-(--mc-ink)",
                )}
              >
                <span className="text-sm font-semibold">{tab.title}</span>
                <span className="text-sm tabular-nums text-(--mc-ink-secondary)">{tab.value}</span>
                {tab.running && (
                  <span
                    role="progressbar"
                    aria-label={`${tab.title} progress`}
                    className="absolute inset-x-3 bottom-0.5 h-0.5 animate-pulse rounded"
                    style={{ background: "var(--wb-agent)" }}
                  />
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </Section>
  );
}

/** The results this exploration keeps, one tab per run. */
const Shelf = ({ shelf }: SectionProps & { shelf: ShelfState }) => (
  <ShelfView tabs={shelfTabs(shelf.analyses)} selected={shelf.selected?.id} onSelect={shelf.select} />
);

export default Shelf;
