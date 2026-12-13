import type { Author } from "@metacensus/library-api";
import { describe, expect, it } from "vitest";
import { authorName, authorsLine, lookupOf } from "./publication";

const person = (given: string, family: string): Author => ({ given, family, literal: "", orcid: "" });

describe("authorName", () => {
  it("names a person given then family, and a group by its name", () => {
    expect(authorName(person("Jane A", "Smith"))).toBe("Jane A Smith");
    expect(authorName({ ...person("", ""), literal: "Sleep Study Group" })).toBe("Sleep Study Group");
  });
});

describe("authorsLine", () => {
  it("lists up to three authors, then et al.", () => {
    const four = [person("A", "One"), person("B", "Two"), person("C", "Three"), person("D", "Four")];

    expect(authorsLine(four.slice(0, 3))).toBe("A One, B Two, C Three");
    expect(authorsLine(four)).toBe("A One, B Two, C Three, et al.");
  });
});

describe("lookupOf", () => {
  it.each([
    ["31452104", { doi: "", pmid: "31452104" }],
    ["PMID: 31452104", { doi: "", pmid: "31452104" }],
    ["10.1000/xyz123", { doi: "10.1000/xyz123", pmid: "" }],
    ["doi:10.1000/xyz123", { doi: "10.1000/xyz123", pmid: "" }],
    [" https://doi.org/10.1000/xyz123 ", { doi: "10.1000/xyz123", pmid: "" }],
  ])("reads %j", (entry, lookup) => {
    expect(lookupOf(entry)).toEqual(lookup);
  });

  it("asks for nothing when empty", () => {
    expect(lookupOf("  ")).toBeNull();
  });
});
