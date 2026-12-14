import { Prop_Type } from "@metacensus/library-api";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { listProps, createProp } = vi.hoisted(() => ({ listProps: vi.fn(), createProp: vi.fn() }));
vi.mock("@/lib/apiClient", () => ({ apiClient: { listProps, createProp } }));

import { paperScreeningQuery, proposeScreening, screeningQuery } from "./screening";

describe("screening reads and writes", () => {
  beforeEach(() => vi.clearAllMocks());

  it("reads a topic's screening props by type", async () => {
    listProps.mockImplementation(({ type }) => Promise.resolve([{ id: type }]));

    const props = await screeningQuery("t1").queryFn!({} as never);

    expect(listProps.mock.calls.map(([request]) => request)).toEqual([
      { topicId: "t1", type: Prop_Type.PaperScreen },
      { topicId: "t1", type: Prop_Type.PaperEligible },
    ]);
    expect(props.map(({ id }) => id)).toEqual([Prop_Type.PaperScreen, Prop_Type.PaperEligible]);
  });

  it("reads one paper's props by its id, and drops any whose subject is another paper", async () => {
    listProps.mockResolvedValue([
      { id: "mine", subject: { paperId: "p1" } },
      { id: "other", subject: { paperId: "p2" } },
      { id: "none" },
    ]);

    const props = await paperScreeningQuery("t1", "p1").queryFn!({} as never);

    expect(listProps).toHaveBeenCalledWith({ topicId: "t1", paperId: "p1" });
    expect(props.map(({ id }) => id)).toEqual(["mine"]);
  });

  it("proposes a screening about the paper", async () => {
    await proposeScreening("t1", "p1", Prop_Type.PaperEligible, "Eligible.");

    expect(createProp).toHaveBeenCalledWith({
      topicId: "t1",
      content: { topicId: "t1", type: Prop_Type.PaperEligible, description: "Eligible.", subject: { paperId: "p1" } },
    });
  });
});
