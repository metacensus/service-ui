import { describe, expect, it } from "vitest";
import { passage, protocol } from "./fixtures";
import { citationId, cite, missing, quoteOf, setValues, uncite, valueOf } from "./model";

describe("valueOf", () => {
  it("reads an element with no value as empty", () => {
    expect(valueOf([], "pelm:author")).toEqual({ elementId: "pelm:author", values: [], evidence: [] });
  });
});

describe("setValues", () => {
  it("adds an element's value, then replaces it", () => {
    const once = setValues([], "pelm:author", ["Smith"]);
    expect(once).toEqual([{ elementId: "pelm:author", values: ["Smith"], evidence: [] }]);
    expect(setValues(once, "pelm:author", ["Jones"])).toEqual([
      { elementId: "pelm:author", values: ["Jones"], evidence: [] },
    ]);
  });

  it("drops a cleared element that cites nothing", () => {
    expect(setValues(setValues([], "pelm:author", ["Smith"]), "pelm:author", [])).toEqual([]);
  });

  it("keeps a blank value, so a field being typed into shows it", () => {
    expect(setValues([], "pelm:author", [" "])).toEqual([
      { elementId: "pelm:author", values: [" "], evidence: [] },
    ]);
  });

  it("keeps a cleared element's evidence", () => {
    const cited = cite(setValues([], "pelm:author", ["Smith"]), "pelm:author", passage("Smith et al."));
    expect(setValues(cited, "pelm:author", [])).toEqual([
      { elementId: "pelm:author", values: [], evidence: [passage("Smith et al.")] },
    ]);
  });

  it("leaves the other elements as they are", () => {
    const both = setValues(setValues([], "pelm:author", ["Smith"]), "pelm:genotyped", ["40"]);
    expect(setValues(both, "pelm:genotyped", ["41"])).toEqual([
      { elementId: "pelm:author", values: ["Smith"], evidence: [] },
      { elementId: "pelm:genotyped", values: ["41"], evidence: [] },
    ]);
  });
});

describe("cite", () => {
  it("adds passages to an element's evidence in the order cited", () => {
    const values = cite(cite([], "pelm:genotyped", passage("40 patients")), "pelm:genotyped", passage("n = 40", 2));
    expect(valueOf(values, "pelm:genotyped").evidence).toEqual([passage("40 patients"), passage("n = 40", 2)]);
  });

  it("cites a passage once, whatever its provenance", () => {
    const anchor = passage("40 patients");
    const again = { ...anchor, body: { producer: "user:1", method: "select" as const, time: "2026-12-13T00:00:00Z" } };
    expect(valueOf(cite(cite([], "pelm:genotyped", anchor), "pelm:genotyped", again), "pelm:genotyped").evidence).toEqual([
      anchor,
    ]);
  });
});

describe("uncite", () => {
  it("removes the one citation named", () => {
    const values = cite(cite(setValues([], "pelm:genotyped", ["40"]), "pelm:genotyped", passage("a")), "pelm:genotyped", passage("b"));
    expect(valueOf(uncite(values, "pelm:genotyped", 0), "pelm:genotyped").evidence).toEqual([passage("b")]);
  });

  it("leaves the other citations' ids as they were", () => {
    const values = cite(cite([], "pelm:genotyped", passage("a")), "pelm:genotyped", passage("b", 2));
    const ids = (all: typeof values) =>
      valueOf(all, "pelm:genotyped").evidence.map((anchor) => citationId("pelm:genotyped", anchor));
    expect(ids(uncite(values, "pelm:genotyped", 0))).toEqual(ids(values).slice(1));
  });

  it("drops an element left with neither a value nor evidence", () => {
    expect(uncite(cite([], "pelm:genotyped", passage("a")), "pelm:genotyped", 0)).toEqual([]);
  });
});

describe("missing", () => {
  it("names every required element with no value, in the protocol's order", () => {
    expect(missing(protocol, []).map((element) => element.elementId)).toEqual([
      "pelm:author",
      "pelm:design",
      "pelm:genotyped",
    ]);
  });

  it("counts blank text and evidence alone as no value", () => {
    const values = cite(setValues([], "pelm:author", ["  "]), "pelm:genotyped", passage("40 patients"));
    expect(missing(protocol, values).map((element) => element.elementId)).toEqual([
      "pelm:author",
      "pelm:design",
      "pelm:genotyped",
    ]);
  });

  it("is empty once each required element has a value", () => {
    const values = [
      ["pelm:author", "Smith"],
      ["pelm:design", "rct"],
      ["pelm:genotyped", "40"],
    ].reduce((all, [id, value]) => setValues(all, id, [value]), [] as ReturnType<typeof setValues>);
    expect(missing(protocol, values)).toEqual([]);
  });
});

describe("quoteOf", () => {
  it("reads an anchor's quote", () => {
    expect(quoteOf(passage("40 patients"))).toBe("40 patients");
  });
});
