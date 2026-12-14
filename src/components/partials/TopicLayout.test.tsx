import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@metacensus/library-api";
import TopicLayout from "./TopicLayout";

const state = vi.hoisted(() => ({ error: undefined as unknown }));

vi.mock("@/hooks/useTopics", () => ({
  useTopic: () => ({ data: undefined, error: state.error }),
}));
vi.mock("@/lib/routerLink", () => ({
  useRouterLink: () => (to: string) => ({ href: to, linkProps: {} }),
}));
vi.mock("./TopicHeader", () => ({ default: () => <header>header</header> }));
vi.mock("@/components/partials/topics/TopicFlowNav", () => ({ default: () => <nav>steps</nav> }));
vi.mock("@/app/(authenticated)/topics/[topicId]/PushRecentlyViewedTopic", () => ({
  PushRecentlyViewedTopic: () => <i>pushed</i>,
}));

const render = () =>
  renderToStaticMarkup(
    <TopicLayout topicId="topc:nope">
      <main>page</main>
    </TopicLayout>
  );

describe("TopicLayout", () => {
  it("wraps the page with the header and step bar and records the visit", () => {
    state.error = undefined;
    const html = render();
    expect(html).toContain("header");
    expect(html).toContain("steps");
    expect(html).toContain("pushed");
    expect(html).toContain("page");
  });

  it("answers an unknown topic with a message and a link back, and records nothing", () => {
    state.error = new ApiError("GET", "/topic/topc%3Anope", 404, "");
    const html = render();
    expect(html).toContain("Topic not found");
    expect(html).toContain("This topic doesn&#x27;t exist, or was removed.");
    expect(html).toContain('href="/topics"');
    expect(html).not.toContain("header");
    expect(html).not.toContain("steps");
    expect(html).not.toContain("pushed");
    expect(html).not.toContain("page");
  });
});
