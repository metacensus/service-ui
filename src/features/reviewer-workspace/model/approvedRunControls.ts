// Data → Table's controls over the approved version: which ticked papers a removal takes, and the table's row filter.

/** The ticked papers a removal takes: those listed and still in the approved version, in list order. */
export function removable(listedIds: readonly string[], ticked: ReadonlySet<string>, removed: ReadonlyMap<string, unknown>): string[] {
  return listedIds.filter((id) => ticked.has(id) && !removed.has(id));
}

/** The papers a tick can select: those still in the approved version. */
export const selectable = (listedIds: readonly string[], removed: ReadonlyMap<string, unknown>): string[] =>
  listedIds.filter((id) => !removed.has(id));

export const canSelectAll = (selectableIds: readonly string[], ticked: ReadonlySet<string>) =>
  selectableIds.some((id) => !ticked.has(id));

export const canUnselectAll = (selectableIds: readonly string[], ticked: ReadonlySet<string>) =>
  selectableIds.some((id) => ticked.has(id));

export const removeLabel = (count: number) => `Remove ${count} from approved version`;

/** The dialog's subject: the paper's name, or a count of papers. */
export const selectionSubject = (names: readonly string[]): string =>
  names.length === 1 ? names[0]! : `${names.length} papers`;

/** Data → Table's row filter: every paper, or only those in the approved version. */
export type TableView = "all" | "approved";

export function viewFilter<T>(entries: T[], idOf: (entry: T) => string, view: TableView, removed: ReadonlyMap<string, unknown>): T[] {
  return view === "approved" ? entries.filter((entry) => !removed.has(idOf(entry))) : entries;
}
