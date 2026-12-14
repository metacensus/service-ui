import { Prop_Type, type PropRecord } from "@metacensus/library-api";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ createProp: vi.fn() }));
vi.mock("@/lib/apiClient", () => ({ apiClient: api }));

import { pendingAdmissions, proposeAdmissionMutation } from "./admissions";

const prop = (id: string, type: Prop_Type, userId?: string): PropRecord =>
  ({ id, topicId: "t1", type, description: "", target: userId ? { userId } : undefined }) as PropRecord;

describe("pendingAdmissions", () => {
  it("keeps the UserAdmit props whose user is not yet a member", () => {
    const props = [
      prop("p1", Prop_Type.UserAdmit, "u2"),
      prop("p2", Prop_Type.UserAdmit, "u1"),
      prop("p3", Prop_Type.Statement),
      prop("p4", Prop_Type.UserExpulse, "u1"),
    ];
    expect(pendingAdmissions(props, [{ id: "u1" }]).map((p) => p.id)).toEqual(["p1"]);
  });
});

describe("proposeAdmissionMutation", () => {
  it("names the user as the prop's target and leaves its author to the server", async () => {
    api.createProp.mockResolvedValue({});
    const { mutationFn } = proposeAdmissionMutation(new QueryClient(), "t1");
    await mutationFn!({ userId: "u2", description: "Ada screens papers." }, undefined as never);
    expect(api.createProp).toHaveBeenCalledWith({
      topicId: "t1",
      content: { topicId: "t1", type: Prop_Type.UserAdmit, description: "Ada screens papers.", target: { userId: "u2" } },
    });
  });
});
