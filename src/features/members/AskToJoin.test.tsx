import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Standing } from "./hooks";

const state = vi.hoisted(() => ({ standing: undefined as Standing | undefined }));
const api = vi.hoisted(() => ({ createProp: vi.fn() }));
vi.mock("@/lib/apiClient", () => ({ apiClient: api }));
vi.mock("@/hooks/useCanSign", () => ({ useCanSign: () => true }));
vi.mock("@/hooks/useGetUserId", () => ({ useSelf: () => ({ data: { id: "u3", name: "Cy" } }) }));
vi.mock("./hooks", () => ({ useAdmissions: () => ({ standing: state.standing }) }));

import { AskToJoin } from "./AskToJoin";

const render = () =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <AskToJoin topicId="t1" />
    </QueryClientProvider>
  );

describe("AskToJoin", () => {
  it("offers a non-member to ask to join", () => {
    state.standing = "outside";
    expect(render()).toContain("Ask to join");
  });

  it("shows a pending request in place of the action", () => {
    state.standing = "asking";
    const markup = render();
    expect(markup).toContain("Request pending");
    expect(markup).not.toContain("Ask to join");
  });

  it("shows a member nothing", () => {
    state.standing = "member";
    expect(render()).toBe("");
  });

});
