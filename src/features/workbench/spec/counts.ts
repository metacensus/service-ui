import type { AnalysisCounts, RunFrame_Entity, RunFrame_Field } from "@metacensus/library-api";

/** A field the contract lets hold a count. */
const isCount = ({ type }: RunFrame_Field) => type === "integer" || type === "quantity";

/** The fields a selection can name as its counts: each integer or quantity field of the frame. */
export const countFieldsOf = (entities: RunFrame_Entity[]): string[] =>
  entities.flatMap((entity) => entity.fields.filter(isCount).map((field) => field.name));

const EVENTS = /^(n_?)?events?$|^cases?$/i;
const LOOSE_EVENTS = /event|case/i;
const NOT_EVENTS = /non|percent|rate/i;
const namesEvents = (name: string) => EVENTS.test(name) || (LOOSE_EVENTS.test(name) && !NOT_EVENTS.test(name));
const TOTAL = /total|size|denominator|^n$|^n_/i;

/** The counts a selection starts with, from the run frame's last entity
 *  holding two count fields, preferring one that names an events field: the events field (else its first count field) and the field
 *  named for a total, size or denominator (else the next). */
export const defaultCounts = (entities: RunFrame_Entity[]): AnalysisCounts | undefined => {
  const held = [...entities].reverse().map((entity) => countFieldsOf([entity])).filter((fields) => fields.length >= 2);
  const names = held.find((fields) => fields.some(namesEvents)) ?? held[0];
  if (!names) return undefined;
  const events = names.find((name) => EVENTS.test(name)) ?? names.find(namesEvents) ?? names[0]!;
  const rest = names.filter((name) => name !== events);
  const total = rest.find((name) => TOTAL.test(name)) ?? rest[0]!;
  return { events, total };
};
