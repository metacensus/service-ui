// The rules behind a value, as a result's cell names them: each rule, its version
// and the passages it used, in the order the engine applied them. Nothing here
// says what a rule does; the app holds only the rule's own name.

import type { Run } from "@metacensus/library-api";
import type { RuleCell } from "@/lib/cellEvidence";
import type { ProvenanceEntry, ProvSource } from "../types";

/** One rule's part in a value: its id as the engine gave it, its version (empty when none is given) and the passages it used. */
export interface ValueRule {
  rule: string;
  version: string;
  passages: ProvSource[];
}

/** A cell's provenance with the rules behind it. `rules` is empty both where the engine names none and where the result predates the field. */
export type Provenance = ProvenanceEntry & {
  missing_reason?: string;
  rules?: ValueRule[];
  /** The field's `mode` is "stated": the paper prints the value, so its rules confirm it. Unset where the run's mode is not known. */
  stated?: boolean;
};

/** A rule's name with spaces for underscores; the exact name stays beside it. */
export const plainRule = (rule: string) => rule.replaceAll("_", " ");

/** The cell's rules in order, each with the passages its evidence keys name; a key the result does not hold is left out. */
export function rulesOf(
  cell: RuleCell,
  passageOf: (key: string) => ProvSource | undefined,
): ValueRule[] {
  return (cell.derivations ?? []).map(({ rule, version, evidenceKeys }) => ({
    rule,
    version,
    passages: [...new Set(evidenceKeys)].flatMap((key) => passageOf(key) ?? []),
  }));
}

/** Whether a field's mode in the run's frame for `schemaVersion` is "stated"; unset when the run holds no such field. */
export function isStated(
  run: Run | undefined,
  schemaVersion: string,
  entity: string,
  field: string,
): boolean | undefined {
  const found = run?.frames
    .find((frame) => frame.version === schemaVersion)
    ?.entities.find((e) => e.name === entity)
    ?.fields.find((f) => f.name === field);
  return found ? found.mode === "stated" : undefined;
}

/** Whether two passages are one: the same place, page and words. */
export const sameSource = (a: ProvSource | null, b: ProvSource) =>
  Boolean(a) &&
  a!.location === b.location &&
  a!.page === b.page &&
  a!.quote === b.quote;

/** A rule step's identity, so findings with the same steps group. */
const signature = (rules: readonly ValueRule[]) =>
  JSON.stringify(
    rules.map((r) => [
      r.rule,
      r.version,
      r.passages.map((p) => [p.location, p.page, p.quote]),
    ]),
  );

export interface RuleGroup {
  rowIndexes: number[];
  rules: ValueRule[];
}

/** A shared value's findings grouped by the rules they name, the largest group first; findings that name none are counted apart. */
export function ruleGroupsFor(
  rows: readonly {
    row_index: number;
    provenance: Record<string, ProvenanceEntry>;
  }[],
  field: string,
) {
  const byKey = new Map<string, RuleGroup>();
  const withoutRules: number[] = [];
  for (const row of rows) {
    const rules =
      (row.provenance[field] as Provenance | undefined)?.rules ?? [];
    if (rules.length === 0) {
      withoutRules.push(row.row_index);
      continue;
    }
    const key = signature(rules);
    const group = byKey.get(key);
    if (group) group.rowIndexes.push(row.row_index);
    else byKey.set(key, { rowIndexes: [row.row_index], rules });
  }
  return {
    groups: [...byKey.values()].sort(
      (a, b) => b.rowIndexes.length - a.rowIndexes.length,
    ),
    withoutRules,
  };
}
