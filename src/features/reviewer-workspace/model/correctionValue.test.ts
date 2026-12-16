import { describe, expect, it } from "vitest";
import { Value_Kind, type Value } from "@metacensus/library-api";
import { parseCorrectionValue } from "./correctionValue";

const cell = (fields: Partial<Value> & Pick<Value, "kind">): Value => ({
  text: "",
  number: "",
  flag: false,
  missing: "",
  ...fields,
});
const corrected = (input: string, of: Value) => {
  const result = parseCorrectionValue(input, of);
  return result.ok ? result.value : result.error;
};

describe("parseCorrectionValue", () => {
  it("gives the value in the cell's kind", () => {
    expect(corrected("  CYP2D6 ", cell({ kind: Value_Kind.Text, text: "CYP2C9" }))).toEqual(
      cell({ kind: Value_Kind.Text, text: "CYP2D6" })
    );
    expect(corrected("0.25", cell({ kind: Value_Kind.Number, number: "1" }))).toEqual(
      cell({ kind: Value_Kind.Number, number: "0.25" })
    );
    expect(corrected("No", cell({ kind: Value_Kind.Flag, flag: true }))).toEqual(
      cell({ kind: Value_Kind.Flag, flag: false })
    );
  });

  it("keeps a term's vocabulary and a quantity's scale", () => {
    const term = cell({ kind: Value_Kind.Term, term: { vocabulary: "arm.drug", id: "warfarin", printed: "Warfarin" } });
    expect(corrected("Heparin", term)).toEqual(
      cell({ kind: Value_Kind.Term, term: { vocabulary: "arm.drug", id: "", printed: "Heparin" } })
    );
    const quantity = cell({ kind: Value_Kind.Quantity, quantity: { asPrinted: "33.3%", scale: "percent", value: "33.3" } });
    expect(corrected("40", quantity)).toEqual(
      cell({ kind: Value_Kind.Quantity, quantity: { asPrinted: "40", scale: "percent", value: "40" } })
    );
  });

  it("writes a decimal plainly, without a leading plus or a trailing point", () => {
    expect(corrected("+12.", cell({ kind: Value_Kind.Number }))).toEqual(cell({ kind: Value_Kind.Number, number: "12" }));
    expect(corrected("-0.5", cell({ kind: Value_Kind.Number }))).toEqual(cell({ kind: Value_Kind.Number, number: "-0.5" }));
  });

  it("corrects a missing value by text", () => {
    expect(corrected("120", cell({ kind: Value_Kind.Missing, missing: "not_reported" }))).toEqual(
      cell({ kind: Value_Kind.Text, text: "120" })
    );
  });

  it("refuses a value the kind can't hold", () => {
    expect(corrected("2.5.1", cell({ kind: Value_Kind.Number }))).toBe("Enter a decimal number.");
    expect(corrected("1.2-3.4", cell({ kind: Value_Kind.Quantity }))).toBe("Enter a decimal number.");
    expect(corrected("maybe", cell({ kind: Value_Kind.Flag }))).toBe('Enter "yes" or "no".');
    expect(corrected("lots", cell({ kind: Value_Kind.Quantity }))).toBe("Enter a decimal number.");
    expect(corrected(" ", cell({ kind: Value_Kind.Text }))).toBe("Enter a corrected value.");
  });
});
