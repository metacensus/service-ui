import { Value_Kind, type Value } from "@metacensus/library-api";

export type CorrectionValueResult =
  | { ok: true; value: Value }
  | { ok: false; error: string };

const DECIMAL = /^[+-]?(\d+(\.\d*)?|\.\d+)$/;

/** A plain decimal, without a leading "+" or a trailing "."; null for anything else. */
const decimal = (typed: string) => (DECIMAL.test(typed) ? typed.replace(/^\+/, "").replace(/\.$/, "") : null);

const value = (fields: Partial<Value> & Pick<Value, "kind">): CorrectionValueResult => ({
  ok: true,
  value: { text: "", number: "", flag: false, missing: "", ...fields },
});

/** The value a member types, in the kind of the cell it corrects: a term keeps its
 *  vocabulary and a quantity its scale; a missing value is corrected by text. */
export function parseCorrectionValue(input: string, cell: Value): CorrectionValueResult {
  const typed = input.trim();
  if (!typed) return { ok: false, error: "Enter a corrected value." };

  switch (cell.kind) {
    case Value_Kind.Number: {
      const number = decimal(typed);
      return number === null
        ? { ok: false, error: "Enter a decimal number." }
        : value({ kind: Value_Kind.Number, number });
    }
    case Value_Kind.Flag: {
      const flag = { yes: true, true: true, no: false, false: false }[typed.toLowerCase()];
      return flag === undefined
        ? { ok: false, error: 'Enter "yes" or "no".' }
        : value({ kind: Value_Kind.Flag, flag });
    }
    case Value_Kind.Term:
      return value({
        kind: Value_Kind.Term,
        term: { vocabulary: cell.term?.vocabulary ?? "", id: "", printed: typed },
      });
    case Value_Kind.Quantity: {
      const number = decimal(typed);
      return number === null
        ? { ok: false, error: "Enter a decimal number." }
        : value({
            kind: Value_Kind.Quantity,
            quantity: { asPrinted: number, scale: cell.quantity?.scale ?? "", value: number },
          });
    }
    default:
      return value({ kind: Value_Kind.Text, text: typed });
  }
}
