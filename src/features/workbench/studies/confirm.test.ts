import { AnalysisMeasure_Kind, UnsignedClient } from "@metacensus/library-api";
import { describe, expect, it } from "vitest";
import { createFake } from "../fake/fake";
import { TOPIC } from "../fake/fixtures";
import { fakeFetch } from "../fake/serve";
import { SpecStore } from "../spec/store";
import { confirmRevision } from "./confirm";
import { SPEC, studiesFixture } from "./fixtures";
import { leaveOut, putBack } from "./model";

const setup = () => {
  const api = new UnsignedClient({ baseUrl: "", fetch: fakeFetch(createFake({ fixture: studiesFixture() })) });
  return { api, read: () => api.getAnalysisSpec({ topicId: TOPIC, analysisSpecId: SPEC }) };
};

describe("leaving out through the spec's write", () => {
  it("saves an exclusion as a new revision, and Put back removes it", async () => {
    const { api, read } = setup();
    const store = new SpecStore(api, TOPIC);
    store.read({ spec: await read() });

    await store.write({ comparability: { exclusions: leaveOut((await read()).comparability!.exclusions, "p5", "u1") } });
    const left = await read();
    expect(left.revision).toBe(2);
    expect(left.comparability?.exclusions.map((e) => e.paperId)).toEqual(["p3", "p5"]);

    await store.write({ comparability: { exclusions: putBack(left.comparability!.exclusions, "p5") } });
    expect((await read()).comparability?.exclusions.map((e) => e.paperId)).toEqual(["p3"]);
    expect(store.view()?.content.selection?.measure).toBe(AnalysisMeasure_Kind.OddsRatio);
  });
});

describe("confirming the studies", () => {
  it("confirms the revision as read", async () => {
    const { api, read } = setup();
    const outcome = await confirmRevision(api, await read());
    expect(outcome).toMatchObject({ kind: "confirmed", confirmation: { analysisSpecId: SPEC, revision: 1 } });
    expect((await read()).confirmation?.revision).toBe(1);
  });

  it("rereads on a 409 and confirms nothing", async () => {
    const { api, read } = setup();
    const stale = await read();
    await api.updateAnalysisSpec({ ...stale, analysisSpecId: SPEC, expectedRevision: 1 });
    const outcome = await confirmRevision(api, stale);
    expect(outcome.kind).toBe("stale");
    if (outcome.kind === "stale") expect(outcome.latest.revision).toBe(2);
    expect((await read()).confirmation).toBeUndefined();
  });
});
