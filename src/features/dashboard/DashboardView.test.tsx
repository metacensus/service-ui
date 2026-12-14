import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { DashboardView, type DashboardState } from "@/features/dashboard/DashboardView";
import { awaitingVote, recentTopics } from "@/features/dashboard/model";

const link = (to: string) => ({ href: to, linkProps: {} });
const render = (state: DashboardState) =>
  renderToStaticMarkup(<DashboardView state={state} link={link} onRetry={vi.fn()} />);

describe("Dashboard", () => {
  it("loads", () => {
    expect(render({ kind: "loading" })).toContain("Loading your dashboard");
  });

  it("offers a retry when a read fails", () => {
    const markup = render({ kind: "error" });
    expect(markup).toContain("did not load");
    expect(markup).toContain("Try again");
  });

  it("greets the member and lists the member's topics with their link, waiting votes and join date", () => {
    const markup = render({
      kind: "ready",
      name: "Ada",
      rows: [{ id: "topic:1", name: "Sleep", awaiting: 7, joined: "2026-03-04T10:00:00Z" }],
      recent: [{ id: "topic:1", name: "Sleep" }],
    });
    expect(markup).toContain("Hello, Ada");
    expect(markup).toContain('href="/topics/topic:1/topic-dashboard"');
    expect(markup).toContain(">7<");
    expect(markup).toContain("Mar 4, 2026");
    expect(markup).toContain("Recently viewed");
  });

  it("with no topics, one link styled as a button leads to Topics", () => {
    const markup = render({ kind: "ready", name: "Ada", rows: [], recent: [] });
    expect(markup).toContain("View Topics");
    expect(markup).toContain('href="/topics"');
    expect(markup).not.toContain("<button");
  });
});

describe("dashboard model", () => {
  it("counts the live props the member has not voted on", () => {
    const props = [{ id: "p1" }, { id: "p2" }, { id: "p3", removal: {} }, { id: "p4" }];
    expect(awaitingVote(props, [{ propId: "p2" }])).toBe(2);
    expect(awaitingVote(props, [{ propId: "p2", removal: {} }])).toBe(3);
  });

  it("orders recently viewed newest first and drops topics no longer held", () => {
    const topics = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
    expect(recentTopics(["a", "gone", "b"], topics).map((t) => t.id)).toEqual(["b", "a"]);
    expect(recentTopics(undefined, topics)).toEqual([]);
  });
});
