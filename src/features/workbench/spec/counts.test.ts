import type { RunFrame_Entity } from "@metacensus/library-api";
import { describe, expect, it } from "vitest";
import { countFieldsOf, defaultCounts } from "./counts";

const entity = (name: string, fields: [string, string][]): RunFrame_Entity => ({
  name,
  parent: "",
  key: [],
  fields: fields.map(([field, type]) => ({
    name: field,
    type,
    description: "",
    mode: "stated",
    required: false,
    vocabulary: "",
    printedField: "",
    missingReasons: [],
  })),
});

describe("counts fields", () => {
  const study = entity("study", [["design", "string"], ["participants", "integer"], ["year", "number"]]);
  const arm = entity("arm", [["label", "string"], ["n", "integer"], ["cases", "quantity"], ["dose", "number"]]);

  it("are the integer and quantity fields", () => {
    expect(countFieldsOf([study, arm])).toEqual(["participants", "n", "cases"]);
  });

  it("default to the last entity holding two, events by its name and the total by its", () => {
    expect(defaultCounts([study, arm])).toEqual({ events: "cases", total: "n" });
    expect(defaultCounts([arm, study])).toEqual({ events: "cases", total: "n" });
  });

  it("default to the last entity that names an events field, over a later one that only holds counts", () => {
    const arm2 = entity("arm", [["events", "integer"], ["non_events", "integer"], ["n", "integer"]]);
    const result = entity("result", [["ordinal", "integer"], ["estimate", "quantity"]]);
    expect(defaultCounts([arm2, result])).toEqual({ events: "events", total: "n" });
  });

  it("name events loosely, and never by a non-events or percent field", () => {
    const result = entity("result", [["ordinal", "integer"], ["estimate", "quantity"]]);
    const arm2 = entity("arm", [["non_events", "integer"], ["event_count", "integer"], ["sample_size", "integer"]]);
    expect(defaultCounts([arm2, result])).toEqual({ events: "event_count", total: "sample_size" });
  });

  it("take a denominator as the total", () => {
    const arm2 = entity("arm", [["ordinal", "integer"], ["events", "integer"], ["denominator", "integer"], ["non_events", "integer"]]);
    expect(defaultCounts([arm2])).toEqual({ events: "events", total: "denominator" });
  });

  it("default to the first two when none is named for events or a total", () => {
    expect(defaultCounts([entity("arm", [["a", "integer"], ["b", "integer"], ["c", "integer"]])])).toEqual({ events: "a", total: "b" });
  });

  it("are not defaulted when no entity holds two", () => {
    expect(defaultCounts([study, entity("arm", [["label", "string"]])])).toBeUndefined();
  });
});
