import { describe, expect, it } from "vitest";
import { concernKey, concernStorageKey, readConcerns, writeConcerns } from "./schemaConcerns";

const memory = (initial: Record<string, string> = {}) => {
  const items = new Map(Object.entries(initial));
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
};

describe("concern flags", () => {
  it("keys a concern by the entry and the printed form, and a run's storage by its topic and run", () => {
    expect(concernKey("batch.material", "clay", "red clay")).not.toBe(
      concernKey("batch.material", "clay", "grey clay")
    );
    expect(concernKey("batch.material", "clay", "a")).not.toBe(concernKey("batch.material", "clay:a", ""));
    expect(concernStorageKey("t1", "r1")).not.toBe(concernStorageKey("t2", "r1"));
    expect(concernStorageKey("t1", "r1")).not.toBe(concernStorageKey("t1", "r2"));
  });

  it("reads back what it wrote, apart for each topic and run", () => {
    const store = memory();
    const key = concernKey("batch.material", "clay", "red clay");
    writeConcerns("t1", "r1", { [key]: "A pigment, not a material." }, store);
    expect(readConcerns("t1", "r1", store)).toEqual({ [key]: "A pigment, not a material." });
    expect(readConcerns("t1", "r2", store)).toEqual({});
    expect(readConcerns("t2", "r1", store)).toEqual({});
  });

  it("reads nothing from storage that is absent, unreadable or holds something else", () => {
    const at = concernStorageKey("t1", "r1");
    expect(readConcerns("t1", "r1", null)).toEqual({});
    expect(readConcerns("t1", "r1", memory())).toEqual({});
    expect(readConcerns("t1", "r1", memory({ [at]: "{not json" }))).toEqual({});
    expect(readConcerns("t1", "r1", memory({ [at]: "[1]" }))).toEqual({});
    expect(readConcerns("t1", "r1", memory({ [at]: '{"a":"kept","b":4}' }))).toEqual({ a: "kept" });
  });

  it("does not throw where storage refuses a write", () => {
    const refusing = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
    expect(() => writeConcerns("t1", "r1", { a: "b" }, refusing)).not.toThrow();
    expect(() => writeConcerns("t1", "r1", { a: "b" }, null)).not.toThrow();
  });
});
