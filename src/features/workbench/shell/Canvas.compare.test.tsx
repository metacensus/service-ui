import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { compareFixture } from "../compare/fixtures";
import type { ShelfState } from "../shelf/useShelf";
import { draftFor } from "../spec/model";
import type { SpecHandle } from "../spec/useSpec";

const { mounted, shelf } = vi.hoisted(() => ({ mounted: [] as [string, unknown][], shelf: { current: undefined as unknown } }));
vi.mock("../shelf/useShelf", () => ({ useShelf: (_topic: string, _spec: string, most: number) => (mounted.push(["useShelf", most]), shelf.current) }));
vi.mock("../shelf/Shelf", () => ({ default: ({ most }: { most: number }) => (mounted.push(["shelf", most]), null) }));
vi.mock("../compare/Compare", () => ({ default: () => (mounted.push(["compare", undefined]), null) }));
vi.mock("../result/Result", () => ({ default: () => (mounted.push(["result", undefined]), null) }));

import Canvas from "./Canvas";

const { analyses } = compareFixture();
const state = (comparing: ShelfState["comparing"]): ShelfState => ({
  analyses,
  selected: undefined,
  draft: false,
  select: vi.fn(),
  add: vi.fn(),
  ticked: [],
  setTicked: vi.fn(),
  comparing,
  compare: vi.fn(),
});

const render = (chatFolded: boolean) => {
  mounted.length = 0;
  const spec = { view: { content: draftFor("run-1", "s001") }, latest: undefined, isPending: false, error: null } as unknown as SpecHandle;
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <Canvas topicId="t1" spec={spec} chat={{ fill: vi.fn(), explain: vi.fn() }} chatFolded={chatFolded} />
    </QueryClientProvider>,
  );
  return mounted;
};

describe("the canvas while results are compared", () => {
  it("mounts the comparison in the result's place, two at once with the chat open and three with it folded", () => {
    shelf.current = state(analyses.slice(0, 2));
    expect(render(false)).toEqual([["useShelf", 2], ["shelf", 2], ["compare", undefined]]);
    expect(render(true)).toEqual([["useShelf", 3], ["shelf", 3], ["compare", undefined]]);
  });

  it("mounts the result while nothing is compared", () => {
    shelf.current = state(undefined);
    expect(render(false)).toEqual([["useShelf", 2], ["shelf", 2], ["result", undefined]]);
  });
});
