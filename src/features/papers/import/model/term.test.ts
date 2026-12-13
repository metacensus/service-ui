import { describe, expect, it } from "vitest";
import { dateClause, fieldClause, joinClause } from "./term";

describe("fieldClause", () => {
  it("tags the text with its field, and leaves All fields untagged", () => {
    expect(fieldClause("ti", " sleep ")).toBe("(sleep[ti])");
    expect(fieldClause("mh", "Cannabis")).toBe("(Cannabis[mh])");
    expect(fieldClause("all", "insomnia")).toBe("(insomnia)");
  });

  it("makes no clause from empty text", () => {
    expect(fieldClause("au", "  ")).toBeNull();
  });
});

describe("dateClause", () => {
  it("writes a publication-date range from two date inputs", () => {
    expect(dateClause("2020-01-01", "2024-06-30")).toBe(
      '("2020/01/01"[dp] : "2024/06/30"[dp])',
    );
  });

  it("leaves an empty end open", () => {
    expect(dateClause("2020-01-01", "")).toBe(
      '("2020/01/01"[dp] : "3000/12/31"[dp])',
    );
    expect(dateClause("", "2024-06-30")).toBe(
      '("1000/01/01"[dp] : "2024/06/30"[dp])',
    );
  });

  it("makes no clause from two empty ends", () => {
    expect(dateClause("", "")).toBeNull();
  });
});

describe("joinClause", () => {
  it("starts an empty term with the clause alone", () => {
    expect(joinClause(" ", "NOT", "(sleep[ti])")).toBe("(sleep[ti])");
  });

  it("joins a clause to the term with its operator", () => {
    expect(joinClause("(sleep[ti])", "AND", "(cannabis)")).toBe(
      "(sleep[ti]) AND (cannabis)",
    );
    expect(joinClause("(a) OR (b)", "NOT", "(c[au])")).toBe(
      "(a) OR (b) NOT (c[au])",
    );
  });
});
