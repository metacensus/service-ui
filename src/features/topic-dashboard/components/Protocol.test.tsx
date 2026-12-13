import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Protocol as ProtocolRecord } from "../../../../types/Protocol";
import { failed, loaded, pending } from "../queryFixtures";
import Protocol from "./Protocol";

const noop = () => {};
const render = (query = loaded<ProtocolRecord | null>({ id: 1, title: "PICO", protocolSections: [] })) =>
  renderToStaticMarkup(<Protocol protocolQuery={query} onCreate={noop} onView={noop} onEdit={noop} />);

describe("Protocol", () => {
  it("is loading while the protocol is pending", () => {
    expect(render(pending())).toContain("Loading the protocol");
  });

  it("offers a retry when the protocol fails", () => {
    const html = render(failed());
    expect(html).toContain("Could not load the protocol.");
    expect(html).toContain("Try again");
  });

  it("offers to create one when there is none", () => {
    const html = render(loaded(null));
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
