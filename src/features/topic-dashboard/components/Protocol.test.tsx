import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { useProtocol } from "@/features/protocol";
import { failed, loaded, pending } from "../queryFixtures";
import Protocol from "./Protocol";

const noop = () => {};
type Query = ReturnType<typeof useProtocol>;
const saved = { protocolId: "prtc:1", topicId: "t1", sections: [{ sectionId: "psec:1", title: "PICO", elements: [] }] };
const render = (query: Query = loaded(saved) as Query) =>
  renderToStaticMarkup(<Protocol protocolQuery={query} onCreate={noop} onView={noop} onEdit={noop} />);

describe("Protocol", () => {
  it("is loading while the protocol is pending", () => {
    expect(render(pending() as Query)).toContain("Loading the protocol");
  });

  it("offers a retry when the protocol fails", () => {
    const html = render(failed() as Query);
    expect(html).toContain("Could not load the protocol.");
    expect(html).toContain("Try again");
  });

  it("offers to create one when there is none", () => {
    const html = render(loaded(null) as Query);
    expect(html).toContain("Create protocol");
    expect(html).not.toContain("Edit protocol");
  });

  it("views and edits the protocol it has", () => {
    const html = render();
    expect(html).toContain("PICO");
    expect(html).toContain("View protocol");
    expect(html).toContain("Edit protocol");
  });
});
