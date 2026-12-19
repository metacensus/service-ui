/** The part of a result's cell that names evidence: its own, and each rule's. A result served before the field `derivations` existed holds none. */
export interface RuleCell {
  evidenceKeys: readonly string[];
  derivations?: readonly { rule: string; version: string; evidenceKeys: readonly string[] }[];
}

/** Every evidence key a cell cites: its own, then each rule's. */
export const cellEvidenceKeys = (cell: RuleCell): string[] => [
  ...new Set([...cell.evidenceKeys, ...(cell.derivations ?? []).flatMap((d) => d.evidenceKeys)]),
];
