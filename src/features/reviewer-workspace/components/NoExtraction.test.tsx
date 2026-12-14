import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import NoExtraction from "./NoExtraction";

vi.mock("@/lib/routerLink", async () => (await import("@/features/topic-dashboard/queryFixtures")).routerLinkStub());

describe("NoExtraction", () => {
  it("says there is no extraction and links to the topic's papers", () => {
    const html = renderToStaticMarkup(<NoExtraction topicId="t1" />);
    expect(html).toContain("No extraction yet");
    expect(html).toContain('href="/topics/t1/topic-papers"');
    expect(html).not.toMatch(/Comparanda|DPYD|snapshot/);
  });
});
