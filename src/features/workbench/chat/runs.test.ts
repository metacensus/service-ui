import { describe, expect, it } from "vitest";
import { Analysis_Status, type Analysis } from "@metacensus/library-api";
import { FixtureBuilder, minute as at } from "../fake/fixtures";
import { endsApart, placeAt, placed } from "./runs";

const [base] = new FixtureBuilder().spec("as1").analysis("a1", "as1", "Running").build().analyses;
const run = (id: string, started: number | undefined, more: Partial<Analysis> = {}): Analysis => ({
  ...base!,
  id,
  started: started === undefined ? undefined : at(started),
  recorded: started === undefined ? undefined : at(started),
  ...more,
});
const ended = (id: string, started: number, end: number, status = Analysis_Status.Complete) => run(id, started, { status, recorded: at(end) });
/** Messages recorded at these minutes. */
const thread = (...minutes: number[]) => minutes.map((m) => ({ recorded: at(m) }));
const shape = (slots: ReturnType<typeof placed>) => slots.map((slot) => slot.map((e) => `${e.from}:${e.analysis.id}`));

describe("placing runs by time", () => {
  it("puts a run before the first message recorded after it started, a message at the same instant first", () => {
    expect(placeAt(thread(1, 3, 5), at(2))).toBe(1);
    expect(placeAt(thread(1, 3, 5), at(3))).toBe(2);
    expect(placeAt(thread(1, 3, 5), at(9))).toBe(3);
    expect(placeAt(thread(1, 3), undefined)).toBe(2);
  });

  it("orders runs in one place by start, then id", () => {
    expect(shape(placed(thread(1, 9), [run("b", 4), run("c", 2), run("a", 4)]))).toEqual([[], ["run:c", "run:a", "run:b"], []]);
  });

  it("puts a run with no start after every message", () => {
    expect(shape(placed(thread(1, 2), [run("a", undefined)]))).toEqual([[], [], ["run:a"]]);
  });
});

describe("a run's completion reference", () => {
  it("shows where a finished run ended when a message came between its start and its end", () => {
    expect(shape(placed(thread(1, 3, 5), [ended("a", 2, 4)]))).toEqual([[], ["run:a"], ["ended:a"], []]);
  });

  it("shows for a failed run too", () => {
    expect(shape(placed(thread(3), [ended("a", 2, 4, Analysis_Status.Failed)]))).toEqual([["run:a"], ["ended:a"]]);
  });

  it("is not shown while the run runs, when nothing came between, or without a start", () => {
    const running = run("a", 2, { recorded: at(4) });
    expect(endsApart(thread(3), running)).toBe(false);
    expect(endsApart(thread(1, 5), ended("a", 2, 4))).toBe(false);
    expect(endsApart(thread(3), { ...ended("a", 2, 4), started: undefined })).toBe(false);
  });
});
