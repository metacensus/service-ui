import type { AnalysisCounts, RunFrame_Entity, RunFrame_Field } from "@metacensus/library-api";

/** A field the contract lets hold a count. */
const isCount = ({ type }: RunFrame_Field) => type === "integer" || type === "quantity";

/** The fields a selection can name as its counts: each integer or quantity field of the frame. */
export const countFieldsOf = (entities: RunFrame_Entity[]): string[] =>
  entities.flatMap((entity) => entity.fields.filter(isCount).map((field) => field.name));

/** The counts a selection starts with, as the stats walk picks them: from the
 *  frame's last entity that holds two count fields, the one named for events
 *  (else its first) and the one named for a total or size (else the next). */
export const defaultCounts = (entities: RunFrame_Entity[]): AnalysisCounts | undefined => {
  const names = [...entities].reverse().map((entity) => countFieldsOf([entity])).find((fields) => fields.length >= 2);
  if (!names) return undefined;
  const events = names.find((name) => /event|case/i.test(name)) ?? names[0]!;
  const rest = names.filter((name) => name !== events);
  const total = rest.find((name) => /total|size|^n$|^n_/i.test(name)) ?? rest[0]!;
  return { events, total };
};
