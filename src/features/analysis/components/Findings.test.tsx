import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const { useFindings } = vi.hoisted(() => ({ useFindings: vi.fn() }));
vi.mock("../hooks/useFindings", () => ({ useFindings }));
vi.mock("@/features/pdf-reader", () => ({}));

import { codedFailure } from "@/test/codedFailure";
import Findings from "./Findings";

const failed = (error: unknown) => ({ data: undefined, error, isPending: false, refetch: vi.fn() });

describe("Findings", () => {
  it.each([
    [503, "unavailable", "Run results are not available yet."],
    [501, "unimplemented", "Run results are not available yet."],
    [403, "not_member", "Only this topic&#x27;s members can see its run results."],
  ])("shows a %i %s as a notice, with no Try again", (status, code, words) => {
    useFindings.mockReturnValue(failed(codedFailure("GET", "/topic/t1/run", status, code)));
    const markup = renderToStaticMarkup(<Findings topicId="t1" />);
    expect(markup).toContain(words);
    expect(markup).not.toContain("Try again");
  });

  it("keeps Try again on a transient failure", () => {
    useFindings.mockReturnValue(failed(codedFailure("GET", "/topic/t1/run", 500, "internal")));
    expect(renderToStaticMarkup(<Findings topicId="t1" />)).toContain("Try again");
  });

  it("shows its empty state for a topic with no finished run", () => {
    useFindings.mockReturnValue({ data: null, error: undefined, isPending: false, refetch: vi.fn() });
    expect(renderToStaticMarkup(<Findings topicId="t1" />)).toContain(
      "Results across the papers appear here once a run over them finishes.",
    );
  });
});
